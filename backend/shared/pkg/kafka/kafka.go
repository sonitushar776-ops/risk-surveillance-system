// Package kafka wraps the Confluent Kafka client for producer and consumer operations.
// Provides a unified interface for all services to publish and consume events.
package kafka

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"time"

	"github.com/confluentinc/confluent-kafka-go/v2/kafka"
)

// Config holds Kafka connection configuration.
type Config struct {
	Brokers         string
	GroupID         string
	AutoOffsetReset string // "earliest" or "latest"
	SecurityProtocol string
}

// Producer wraps a Kafka producer with JSON serialization.
type Producer struct {
	p      *kafka.Producer
	logger *slog.Logger
}

// NewProducer creates a new Kafka producer.
func NewProducer(cfg Config, logger *slog.Logger) (*Producer, error) {
	p, err := kafka.NewProducer(&kafka.ConfigMap{
		"bootstrap.servers":       cfg.Brokers,
		"acks":                    "all",   // wait for all replicas
		"retries":                 5,
		"retry.backoff.ms":        500,
		"linger.ms":               5,       // small batching for throughput
		"compression.type":        "snappy",
		"enable.idempotence":      true,    // exactly-once delivery
		"max.in.flight.requests.per.connection": 5,
	})
	if err != nil {
		return nil, fmt.Errorf("create kafka producer: %w", err)
	}

	// Start delivery report goroutine
	go func() {
		for e := range p.Events() {
			switch ev := e.(type) {
			case *kafka.Message:
				if ev.TopicPartition.Error != nil {
					logger.Error("kafka delivery failed",
						"topic", *ev.TopicPartition.Topic,
						"error", ev.TopicPartition.Error,
					)
				}
			}
		}
	}()

	return &Producer{p: p, logger: logger}, nil
}

// Publish serializes the payload to JSON and publishes it to the given topic.
// The key parameter is used for Kafka partitioning (e.g., trader_id for ordering).
func (p *Producer) Publish(ctx context.Context, topic, key string, payload interface{}) error {
	value, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("marshal payload: %w", err)
	}

	msg := &kafka.Message{
		TopicPartition: kafka.TopicPartition{
			Topic:     &topic,
			Partition: kafka.PartitionAny,
		},
		Key:   []byte(key),
		Value: value,
		Headers: []kafka.Header{
			{Key: "content-type", Value: []byte("application/json")},
			{Key: "produced-at", Value: []byte(time.Now().UTC().Format(time.RFC3339Nano))},
		},
	}

	return p.p.Produce(msg, nil)
}

// PublishSync publishes a message and waits for delivery confirmation.
func (p *Producer) PublishSync(ctx context.Context, topic, key string, payload interface{}) error {
	value, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("marshal payload: %w", err)
	}

	deliveryChan := make(chan kafka.Event, 1)
	defer close(deliveryChan)

	msg := &kafka.Message{
		TopicPartition: kafka.TopicPartition{
			Topic:     &topic,
			Partition: kafka.PartitionAny,
		},
		Key:   []byte(key),
		Value: value,
	}

	if err := p.p.Produce(msg, deliveryChan); err != nil {
		return fmt.Errorf("produce message: %w", err)
	}

	select {
	case e := <-deliveryChan:
		m := e.(*kafka.Message)
		if m.TopicPartition.Error != nil {
			return fmt.Errorf("delivery failed: %w", m.TopicPartition.Error)
		}
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

// Flush waits for all pending messages to be delivered. Call before shutdown.
func (p *Producer) Flush(timeoutMs int) int {
	return p.p.Flush(timeoutMs)
}

// Close shuts down the producer.
func (p *Producer) Close() {
	p.Flush(5000)
	p.p.Close()
}

// =============================================================================
// Consumer
// =============================================================================

// MessageHandler is called for each consumed Kafka message.
type MessageHandler func(ctx context.Context, msg *kafka.Message) error

// Consumer wraps a Kafka consumer with automatic offset commit on success.
type Consumer struct {
	c      *kafka.Consumer
	logger *slog.Logger
}

// NewConsumer creates a new Kafka consumer subscribed to the given topics.
func NewConsumer(cfg Config, topics []string, logger *slog.Logger) (*Consumer, error) {
	autoOffset := cfg.AutoOffsetReset
	if autoOffset == "" {
		autoOffset = "latest"
	}

	c, err := kafka.NewConsumer(&kafka.ConfigMap{
		"bootstrap.servers":        cfg.Brokers,
		"group.id":                 cfg.GroupID,
		"auto.offset.reset":        autoOffset,
		"enable.auto.commit":       false,          // manual commit after processing
		"max.poll.interval.ms":     300000,          // 5 minutes max processing time
		"session.timeout.ms":       30000,
		"heartbeat.interval.ms":    3000,
	})
	if err != nil {
		return nil, fmt.Errorf("create kafka consumer: %w", err)
	}

	if err := c.SubscribeTopics(topics, nil); err != nil {
		return nil, fmt.Errorf("subscribe topics: %w", err)
	}

	return &Consumer{c: c, logger: logger}, nil
}

// Consume starts the consume loop. Blocking — run in a goroutine.
// Commits offsets only after the handler returns nil.
func (c *Consumer) Consume(ctx context.Context, handler MessageHandler) error {
	for {
		select {
		case <-ctx.Done():
			return nil
		default:
		}

		msg, err := c.c.ReadMessage(100 * time.Millisecond)
		if err != nil {
			// Timeout is not an error; it just means no new messages
			if kafkaErr, ok := err.(kafka.Error); ok && kafkaErr.Code() == kafka.ErrTimedOut {
				continue
			}
			c.logger.Error("kafka read error", "error", err)
			continue
		}

		if handlerErr := handler(ctx, msg); handlerErr != nil {
			c.logger.Error("message handler error",
				"topic", *msg.TopicPartition.Topic,
				"partition", msg.TopicPartition.Partition,
				"offset", msg.TopicPartition.Offset,
				"error", handlerErr,
			)
			// On handler error, we don't commit — message will be redelivered
			continue
		}

		// Commit offset after successful processing
		if _, err := c.c.CommitMessage(msg); err != nil {
			c.logger.Error("commit failed", "error", err)
		}
	}
}

// Close shuts down the consumer.
func (c *Consumer) Close() error {
	return c.c.Close()
}

// UnmarshalMessage deserializes a Kafka message JSON value into the target type.
func UnmarshalMessage(msg *kafka.Message, target interface{}) error {
	return json.Unmarshal(msg.Value, target)
}

// =============================================================================
// Topic Admin
// =============================================================================

// EnsureTopics creates the required Kafka topics if they don't already exist.
func EnsureTopics(brokers string, topics []TopicSpec) error {
	adminClient, err := kafka.NewAdminClient(&kafka.ConfigMap{
		"bootstrap.servers": brokers,
	})
	if err != nil {
		return fmt.Errorf("create admin client: %w", err)
	}
	defer adminClient.Close()

	topicSpecs := make([]kafka.TopicSpecification, len(topics))
	for i, t := range topics {
		topicSpecs[i] = kafka.TopicSpecification{
			Topic:             t.Name,
			NumPartitions:     t.Partitions,
			ReplicationFactor: t.Replication,
		}
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	results, err := adminClient.CreateTopics(ctx, topicSpecs, kafka.SetAdminOperationTimeout(20*time.Second))
	if err != nil {
		return fmt.Errorf("create topics: %w", err)
	}

	for _, result := range results {
		if result.Error.Code() != kafka.ErrNoError && result.Error.Code() != kafka.ErrTopicAlreadyExists {
			return fmt.Errorf("topic %s: %w", result.Topic, result.Error)
		}
	}

	return nil
}

// TopicSpec defines a Kafka topic to be created.
type TopicSpec struct {
	Name        string
	Partitions  int
	Replication int
}

// DefaultTopics returns the standard topic specifications for the surveillance system.
func DefaultTopics() []TopicSpec {
	return []TopicSpec{
		{Name: "trade.executed", Partitions: 12, Replication: 1},
		{Name: "risk.score.updated", Partitions: 6, Replication: 1},
		{Name: "alert.generated", Partitions: 3, Replication: 1},
		{Name: "audit.log.entry", Partitions: 6, Replication: 1},
		{Name: "infra.metric.collected", Partitions: 3, Replication: 1},
		{Name: "surveillance.flag", Partitions: 6, Replication: 1},
		{Name: "position.updated", Partitions: 12, Replication: 1},
	}
}

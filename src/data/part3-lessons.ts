import { ChapterData } from './types';

export const PART3_CHAPTERS: ChapterData[] = [
  {
    id: 11,
    part: 'Part III: Derived Data',
    title: 'Batch Processing',
    ed1Ref: '1st Ed: Ch. 10',
    readTime: '26 min',
    priority: 'Essential',
    tagline:
      'Batch processing applies the Unix philosophy at petabyte scale: immutable inputs and pure transformations turn catastrophic bugs into harmless re-runs—as long as you tame network shuffles and key skew.',
    keywords: ['batch', 'MapReduce', 'Spark', 'shuffle', 'sort', 'skew', 'immutable', 'backfill', 'dataflow', 'broadcast join'],
    objectives: [
      'Understand why immutable inputs + separate output directories give fearless fault tolerance and effortless bug recovery.',
      'Diagnose why the Shuffle & Sort stage dominates distributed batch runtime—and how Map-Side Combiners and Broadcast Hash Joins eliminate network shuffles.',
      'Defeat straggler tasks caused by hot-key skew (e.g., `NULL` or `"anonymous"` keys) using salting and adaptive query execution.',
    ],
    mentalModel: [
      'Unix pipes (`cat | awk | sort | uniq -c`) scale to petabytes when you keep inputs **immutable** and write outputs to a fresh path—if a bug ships or 20 machines crash, you fix the code and re-run without corrupting source truth.',
      'The **Shuffle** (re-partitioning and sorting mapper outputs over the network by join/group key) is almost always the #1 bottleneck in Spark, MapReduce, and Trino.',
      '**Skew** kills parallel stages: a job waits for its slowest single reducer (straggler). Salting hot keys, pre-aggregating with combiners, or using Broadcast Joins fixes stragglers.',
    ],
    scaleTrap:
      'A Spark join job completes 999 of 1,000 tasks in 90 seconds, then hangs for 3 hours and OOMs on Task #1000 because 18% of rows had `user_id = NULL` and all hashed to one single reducer.',
    simAfterSectionIndex: 1,
    simTitle: 'Interactive Map → Shuffle & Sort → Reduce Pipeline',
    simSubtitle:
      'Compare Uniform vs. Skewed (`anon = 67%`) datasets, toggle Map-Side Combiner to shrink network shuffle packets, and enable Hot-Key Salting to eliminate the straggler.',
    labExperiments: [
      'Start with "Skewed (anon = 67%)" and both optimizations OFF: watch 18 raw messages cross the network and Reducer #1 turn into a `168s 🐢 STRAGGLER` (`anon: 12` + `u1: 2`).',
      'Turn "Map-Side Combiner" ON: watch network shuffle packets drop from 18 down to 9 (50% less network I/O!)—yet Reducer #1 STILL processes all 12 `anon` items.',
      'Now turn "Hot-Key Salting (`anon#0..2`)" ON: watch the `anon` load split evenly across all 3 reducers, slashing stage wall-clock time by >50%!',
    ],
    sections: [
      {
        id: 'ch11-s1',
        heading: '11.1 The Unix Philosophy at Petabyte Scale',
        lead: 'Immutability is not academic elegance—it is your operational safety net when a pipeline processes 100 TB.',
        paragraphs: [
          'Why did Unix pipelines (`grep | awk | sort | uniq`) survive 50+ years? Because each tool reads an immutable input stream, produces a brand-new output stream without mutating the input, and uses a uniform interface (text lines). MapReduce, Apache Spark, and modern lakehouse pipelines (Iceberg/Delta Lake) apply the exact same principle across thousands of machines.',
          'Think about what happens when an engineer accidentally ships a bug in a nightly revenue-aggregation job: if the job mutated rows in place inside an OLTP database, recovering clean numbers is a nightmare. When the job reads immutable raw events from S3 and writes to a new versioned output path (`s3://lake/revenue/v2/`), recovery is trivial: fix the bug, re-run, and atomically swap the pointer!',
          'That same immutability powers **fault tolerance** too: if a cheap spot/preemptible EC2 node dies 20 minutes into a Spark stage, the orchestrator simply re-runs only the lost partition’s deterministic task on another machine.',
        ],
      },
      {
        id: 'ch11-s2',
        heading: '11.2 Shuffle, Joins & Defeating Skew Stragglers',
        lead: 'Whenever you `GROUP BY` or `JOIN` two huge tables, data must move across the network—and one hot key can stall 1,000 cores.',
        paragraphs: [
          'In a distributed **Sort-Merge Join** (Reduce-Side Join), both datasets are hashed by join key and shuffled across rack switches so matching keys land on the same reducer. If one table is small enough to fit in each executor’s RAM (e.g., `< 100 MB`, like a `countries` or `products` lookup table), a **Broadcast Hash Join** sends the small table once to every mapper—eliminating 100% of the network shuffle on the multi-terabyte fact table!',
          'When both tables are huge, beware of **Key Skew** (e.g., millions of events with `user_id = NULL`, `"anonymous"`, or a single bot account). Because `hash(key)` sends every matching key to ONE reducer, 999 reducers finish fast while 1 reducer OOMs. The standard fixes: (1) filter null/non-joinable keys *before* the join, (2) enable Spark Adaptive Query Execution (AQE) skew join, or (3) **salt** the hot key (`key#0..N`) on the large side and replicate the small side `N` times.',
        ],
        codeBlock: {
          lang: 'sql',
          title: 'Spark SQL: Broadcast Join + Filtering Skew Before Shuffle',
          code: `-- 1. Eliminate shuffle on 2 TB fact table with Broadcast Join for small dim table:
SELECT /*+ BROADCAST(p) */ e.user_id, p.category, COUNT(*)
FROM events_2tb e
JOIN products_50mb p ON e.product_id = p.id
WHERE e.user_id IS NOT NULL           -- Drop NULL skew BEFORE shuffling!
GROUP BY e.user_id, p.category;`,
        },
        checkpoint: {
          question: 'Why did Apache Spark replace Hadoop MapReduce even though both use Map/Shuffle/Reduce concepts?',
          answer:
            'MapReduce forced every intermediate stage to materialize and replicate results to disk (HDFS) between jobs. Spark & Flink model multi-stage DAGs as **dataflow engines** that pipeline intermediate data in memory/local buffers and recompute lost partitions via lineage only if a node crashes.',
        },
      },
      {
        id: 'ch11-s3',
        heading: '11.3 Building Derived State Offline (Search Indexes & ML Features)',
        lead: 'Batch jobs don’t just build BI dashboards—they build read-only database files that power live production traffic.',
        paragraphs: [
          'One of DDIA’s sharpest production insights: instead of making a batch job issue 50 million `UPDATE` network calls against your live production database (crushing its CPU and p99!), build immutable read-only database files (e.g., Lucene search segments, RocksDB SSTables, or embedding indexes) inside the batch job, upload them to S3, and swap them atomically onto your serving nodes!',
          'This keeps batch processing cleanly isolated from live OLTP traffic and makes rolling back a bad ML model or search index a 1-second atomic file-pointer switch.',
        ],
        diagram: {
          title: 'Safe Batch-to-Serving Output Pattern (Zero OLTP Impact)',
          caption: 'Click any stage to inspect why building immutable index files beats running millions of live DB writes.',
          height: 205,
          nodes: [
            {
              id: 'raw',
              label: 'Immutable Raw Logs',
              sublabel: 'S3 Parquet / Iceberg',
              x: 16,
              y: 66,
              w: 158,
              h: 72,
              tone: 'neutral',
              detail: 'Append-only historical source of truth. Never mutated by downstream batch jobs.',
            },
            {
              id: 'spark',
              label: 'Dataflow Job (Spark)',
              sublabel: 'Pure Transform + Build',
              x: 236,
              y: 66,
              w: 162,
              h: 72,
              tone: 'accent',
              detail: 'Computes recommendations, embeddings, or search indexes deterministically on cheap spot compute.',
            },
            {
              id: 'art',
              label: 'Immutable SSTable',
              sublabel: 'Versioned Output v42',
              x: 478,
              y: 66,
              w: 158,
              h: 72,
              tone: 'emerald',
              detail: 'Self-contained read-only file artifact written cleanly to object storage—zero live DB load!',
            },
            {
              id: 'serve',
              label: 'Serving Fleet',
              sublabel: 'Atomic Pointer Swap',
              x: 726,
              y: 66,
              w: 140,
              h: 72,
              tone: 'violet',
              detail: 'Downloads v42 locally and swaps atomically; rollback to v41 takes <1 second if metrics dip.',
            },
          ],
          edges: [
            { from: 'raw', to: 'spark', label: 'Read' },
            { from: 'spark', to: 'art', label: 'Write v42', tone: 'emerald' },
            { from: 'art', to: 'serve', label: 'Atomic swap', tone: 'violet' },
          ],
        },
      },
      {
        id: 'ch11-s4',
        heading: '11.4 Distributed Execution Internals: Block Placement, Spilling & Speculative Execution',
        lead: 'How batch engines move code to data, survive RAM exhaustion, and outrun slow hardware stragglers.',
        paragraphs: [
          'Classic Hadoop (HDFS) split huge files into 128 MB replicated blocks across nodes and scheduled map tasks on the exact machine holding that block (moving *code* to *data* rather than moving terabytes over the network). In modern cloud object stores (S3/GCS), compute and storage are disaggregated over high-bandwidth 100 Gbps datacenter networks, so engines like Spark and Trino stream Parquet row-groups directly into local NVMe scratch disks, **spilling sorted shuffle partitions to disk** whenever executor RAM fills up.',
          'What if a single worker gets stuck on a degraded disk or noisy VM (not skewed data, just slow hardware)? Batch schedulers use **Speculative Execution**—similar to Ch. 1’s Hedged Requests! If Task #412 runs 2× slower than the median task, the scheduler launches a duplicate copy on another machine and takes whichever finishes first (safe ONLY because batch tasks write to temporary paths and commit atomically!).',
        ],
      },
      {
        id: 'ch11-s5',
        heading: '11.5 Partitioned Hash Joins & Iterative Graph Processing (Pregel / BSP)',
        lead: 'When two huge tables are ALREADY partitioned the same way, you can join them with zero network shuffle—and graphs need a vertex-centric execution model.',
        paragraphs: [
          'If both `orders` (2 TB) and `users` (500 GB) are pre-bucketed/partitioned by `user_id` into the exact same number of partitions, each mapper can run a **Partitioned Hash Join** (Map-Side Join) reading ONLY Partition `k` of both tables locally—avoiding a full cluster shuffle!',
          'Iterative graph algorithms (PageRank, shortest paths, connected components) perform terribly in plain MapReduce because each hop re-reads the entire graph from disk. **Pregel** (and Apache Giraph / Spark GraphX) uses the **Bulk Synchronous Parallel (BSP)** model: keep vertices in RAM across machines; in each synchronized "superstep," every vertex runs a function, sends messages along outgoing edges, and waits at a barrier until the next superstep—making 50-hop graph traversal orders of magnitude faster.',
        ],
      },
      {
        id: 'ch11-s6',
        heading: '11.6 Modern Lakehouse Table Formats: Apache Iceberg & Delta Lake',
        lead: 'Raw Parquet files on S3 lack ACID transactions, schema evolution, and safe deletes—Lakehouse table formats add a metadata commit log on top.',
        paragraphs: [
          'A major shift highlighted in the 2nd Edition: dumping raw Parquet files into S3 buckets ("data lakes") created messy "data swamps" where failed jobs left half-written files, concurrent writers corrupted directories, and updating/deleting 1 row was painful. **Apache Iceberg** and **Delta Lake** fix this by placing an immutable **JSON/Avro manifest metadata tree** over Parquet files.',
          'Every write creates a brand-new **Snapshot ID** pointing to the exact valid set of Parquet files and swaps a single catalog pointer atomically—giving object storage **ACID Snapshot Isolation**, **Time-Travel queries** (`SELECT * FROM orders VERSION AS OF 42`), safe schema/partition evolution without rewriting old data, and fast file-level pruning via min/max column statistics stored inside manifests!',
        ],
      },
    ],
    tradeoffs: [
      {
        option: 'Sort-Merge / Reduce-Side Join',
        bestFor: 'Joining two massive datasets that neither fit in executor RAM',
        tradeoff: 'Expensive full network shuffle of both datasets; vulnerable to key skew',
        examples: 'Spark `SortMergeJoin`, Hadoop MapReduce',
      },
      {
        option: 'Broadcast Hash Join (Map-Side)',
        bestFor: 'Joining one massive fact table with a small dimension table (<100MB)',
        tradeoff: 'Small table must fit in every mapper’s RAM; zero shuffle needed for the large table',
        examples: 'Spark `BroadcastHashJoin`, Trino/Presto broadcast',
      },
      {
        option: 'Dataflow Engines (Spark/Flink) vs MapReduce',
        bestFor: 'Multi-stage DAG pipelines keeping intermediate state pipelined in memory',
        tradeoff: 'Higher memory pressure; lineage recomputation needed if an executor dies',
        examples: 'Apache Spark, Apache Flink, Google Dataflow/Beam',
      },
    ],
    drills: [
      {
        id: 'ch11-d1',
        tag: 'Skew Stragglers',
        prompt:
          'A nightly Spark job joins a 2 TB clickstream table with a 500 GB users table on `user_id`. 99% of tasks finish in 90 seconds, but 1 reducer runs out of memory because 18% of clicks are logged-out visitors with `user_id = "anonymous"`. What is the cleanest fix?',
        options: [
          'Double the number of reducers from 200 to 400',
          'Filter out or salt the skewed `"anonymous"` key (or split skewed keys into a separate path) so one reducer never absorbs all 18%',
          'Switch the input format from Parquet to CSV',
          'Turn off speculative execution',
        ],
        correctIndex: 1,
        explanation:
          'Adding reducers never splits a single skewed key (`"anonymous"` still hashes to 1 reducer). Filtering non-joinable keys or salting hot keys distributes the work evenly.',
      },
      {
        id: 'ch11-d2',
        tag: 'Join Optimization',
        prompt:
          'You are joining a 4 TB `transactions` Parquet table with a 20 MB `currency_rates` table on `currency_code` inside Spark. The job currently shuffles all 4 TB across the network. Which optimization eliminates that 4 TB shuffle completely?',
        options: [
          'Increase executor disk size',
          'Use a Broadcast Hash Join so the 20 MB `currency_rates` table is loaded into RAM on every mapper and joined locally with zero shuffle of `transactions`',
          'Sort the 4 TB table alphabetically first',
          'Convert `currency_rates` into a graph database',
        ],
        correctIndex: 1,
        explanation:
          'A Broadcast Hash Join broadcasts the tiny 20 MB table once to every worker, allowing each mapper to join its local `transactions` split without moving a single byte of the 4 TB table over the network.',
      },
      {
        id: 'ch11-d3',
        tag: 'Batch Serving Output',
        prompt:
          'Your nightly ML job generates personalized product rankings for 80 million users. Sending 80M `UPDATE` queries directly to your production Postgres DB spikes primary CPU to 100% for 2 hours. What DDIA batch pattern avoids hammering production OLTP?',
        options: [
          'Run the 80M `UPDATE` queries inside one giant `SERIALIZABLE` transaction',
          'Build immutable read-only index/SSTable files inside the batch job and atomically load/swap them onto a dedicated read-serving tier (or bulk-load a separate table)',
          'Disable the Postgres WAL during the nightly job',
          'Sleep 5ms between each of the 80M updates',
        ],
        correctIndex: 1,
        explanation:
          'Building immutable output artifacts offline and swapping them cleanly isolates heavy batch writes from live user latency and gives instant rollbacks.',
      },
      {
        id: 'ch11-d4',
        tag: 'Lakehouse Table Formats',
        prompt:
          'Your analytics team writes Parquet files directly to an S3 folder from Spark. Whenever a job crashes halfway through writing 500 files, BI analysts immediately read corrupted partial totals. How does **Apache Iceberg / Delta Lake** eliminate partial reads on S3?',
        options: [
          'By moving all petabytes out of S3 into a single Postgres server',
          'By tracking table state via immutable versioned snapshot manifests and committing new Parquet files with a single atomic metadata pointer swap—so readers only ever see complete committed snapshots!',
          'By disabling parallel writers completely',
          'By storing all data in uncompressed CSV',
        ],
        correctIndex: 1,
        explanation:
          'Iceberg and Delta Lake bring MVCC Snapshot Isolation to object storage: uncommitted files from crashed jobs are invisible because they are never referenced by the active snapshot pointer.',
      },
      {
        id: 'ch11-d5',
        tag: 'Speculative Execution',
        prompt:
          'Why is Spark’s **Speculative Execution** (running a duplicate copy of a slow straggler task on another node) safe for pure S3/HDFS batch transformations, yet DANGEROUS if a map task calls an external non-idempotent billing API?',
        options: [
          'Batch tasks commit output paths atomically so duplicate speculative outputs are cleanly discarded—whereas external non-idempotent side effects will execute TWICE if both the slow task and speculative copy run!',
          'Speculative execution only works on integer columns',
          'External HTTP APIs cannot be called from Spark',
          'Speculative execution disables network shuffles',
        ],
        correctIndex: 0,
        explanation:
          'Pure deterministic batch transformations writing to staged temp files make speculative retries 100% safe; external side effects without idempotency keys break immediately under speculation or retries.',
      },
    ],
  },
  {
    id: 12,
    part: 'Part III: Derived Data',
    title: 'Stream Processing',
    ed1Ref: '1st Ed: Ch. 11',
    readTime: '30 min',
    priority: 'Core for Scale',
    tagline:
      'Partitioned append-only logs (Kafka) unify durable messaging with replayable consumer offsets—while event-time watermarks and idempotency tame late, out-of-order, and duplicate streams.',
    keywords: ['Kafka', 'stream processing', 'consumer group', 'partitions', 'event time', 'watermark', 'windowing', 'exactly-once', 'idempotency', 'Flink'],
    objectives: [
      'Contrast traditional message queues (RabbitMQ/SQS) with log-based brokers (Kafka/Redpanda/Kinesis) on ordering, replay, and fan-out.',
      'Understand why Kafka partition count caps consumer-group parallelism—and how consumer offsets enable fearless replay.',
      'Master Event Time vs. Processing Time, Watermarks, Window types (Tumbling/Hopping/Session), and practical Exactly-Once semantics via idempotency.',
    ],
    mentalModel: [
      'Queue brokers (SQS/RabbitMQ) delete messages on ACK and distribute individual messages to competing workers (great for slow unordered background jobs); **Log-based brokers (Kafka)** append immutably to partitions and track each consumer group’s offset—enabling fan-out to 10 independent teams and full historical replay.',
      'In Kafka, ordering is guaranteed **only within a single partition**, and max parallelism per consumer group equals the **partition count** (extra consumer pods sit idle!).',
      '**Event time** (when the user tapped "Buy" on a subway) ≠ **Processing time** (when the phone reconnected 12 minutes later). Accurate stream metrics require Event-Time Windows + Watermarks.',
    ],
    scaleTrap:
      'Creating a Kafka topic with 4 partitions and later autoscaling consumers from 4 to 16 pods during a Black Friday spike—12 of the 16 pods sit 100% idle because each partition can only be owned by 1 consumer per group.',
    simAfterSectionIndex: 1,
    simTitle: 'Kafka Partitioned Log, Consumer Groups & Event-Time Window Lab',
    simSubtitle:
      'Scale consumer pods past the 4-partition ceiling, append live events, and inject late mobile events to compare Event-Time vs. Processing-Time windows.',
    labExperiments: [
      'Slide Consumer Group Pods from `4` up to `6`—watch `Pod #5` and `Pod #6` turn red (`IDLE (wasted)`) because only 4 partitions exist!',
      'Slide Consumer Group Pods down to `2`—watch each pod cleanly rebalance and take ownership of 2 partitions (`P0, P2` and `P1, P3`).',
      'Click "+ Produce Late Mobile Event (occurred 10:02, arrived 10:07)" twice—compare the **Event Time (True)** window against the skewed **Processing Time** window!',
    ],
    sections: [
      {
        id: 'ch12-s1',
        heading: '12.1 Message Queues (SQS/RabbitMQ) vs. Log-Based Brokers (Kafka)',
        lead: 'Choosing between SQS and Kafka isn’t a popularity contest—they have fundamentally different concurrency and retention models.',
        paragraphs: [
          'In an **AMQP/JMS Queue (SQS, RabbitMQ)**, once a worker finishes a message and sends `ACK`, the broker deletes it. You can scale from 5 workers to 500 workers instantly, and if Message #1 takes 30 seconds to transcode a video, Message #2 runs concurrently on another worker without waiting. The trade-off: ordering is lost across parallel workers, and you cannot easily replay yesterday’s messages to bootstrap a brand-new analytics service.',
          'In a **Partitioned Log Broker (Kafka, Redpanda, Kinesis)**, every message is appended sequentially to disk in an immutable partition (ordered by offset `0, 1, 2...`) and retained for days or indefinitely. Consumers simply remember one integer per partition: their **current offset**. Adding a brand-new fraud-detection consumer group costs almost zero extra disk and lets it read from offset `0` without touching existing consumers!',
          'The golden rule of Kafka partitioning: partition by entity key (e.g., `order_id` or `user_id`) so all events for that entity land in the SAME partition in strict order—and over-provision partition count enough to cover future peak consumer parallelism (e.g., 12–64 partitions, not 2!).',
        ],
        diagram: {
          title: 'Kafka Partitioned Log + Multiple Independent Consumer Groups',
          caption: 'Click any component to inspect ordering guarantees, offset tracking, and failure modes.',
          height: 225,
          nodes: [
            {
              id: 'prod',
              label: 'Producers',
              sublabel: 'hash(order_id) % P',
              x: 20,
              y: 82,
              w: 152,
              h: 64,
              tone: 'accent',
              detail: 'Routes all events for the same `order_id` to the exact same partition so per-order state transitions stay strictly ordered.',
              failureMode: 'Missing partition key (round-robin) scrambles `OrderCreated` and `OrderCancelled` across partitions!',
            },
            {
              id: 'topic',
              label: 'Topic: orders',
              sublabel: 'P0..P3 (Append Log)',
              x: 256,
              y: 42,
              w: 184,
              h: 145,
              tone: 'amber',
              detail: 'Durable, replicated append-only log segments on disk. Retains events for 7–30 days (or compacted forever), enabling instant replay.',
              failureMode: 'Too few partitions caps max consumer group throughput; one poison-pill message can block its partition until routed to a DLQ.',
            },
            {
              id: 'cg1',
              label: 'Consumer Group A',
              sublabel: 'Billing (offset: 9,420)',
              x: 590,
              y: 26,
              w: 268,
              h: 68,
              tone: 'emerald',
              detail: 'Independent consumer group tracking its own offset. Each partition is owned by at most 1 pod inside Group A.',
            },
            {
              id: 'cg2',
              label: 'Consumer Group B',
              sublabel: 'Analytics (offset: 1,100)',
              x: 590,
              y: 126,
              w: 268,
              h: 68,
              tone: 'violet',
              detail: 'Reads the exact same stream at its own pace—can even rewind to offset 0 to rebuild a warehouse after a bug fix!',
            },
          ],
          edges: [
            { from: 'prod', to: 'topic', label: 'Append', tone: 'accent' },
            { from: 'topic', to: 'cg1', label: 'Pull', tone: 'emerald' },
            { from: 'topic', to: 'cg2', label: 'Independent pull', tone: 'violet' },
          ],
        },
      },
      {
        id: 'ch12-s2',
        heading: '12.2 Event Time, Watermarks, Windowing & Fault Tolerance',
        lead: 'In stream processing, "when did it happen?" and "when did my server see it?" are two different clocks.',
        paragraphs: [
          'If you count "purchases per 5-minute window" using your server’s **Processing Time**, any consumer restart or offline mobile user reconnecting 10 minutes later creates a fake traffic spike in the wrong 5-minute window! Accurate stream processors (Apache Flink, Kafka Streams, Beam) group by **Event Time** (embedded inside the event payload) and track a **Watermark**—a heuristic declaration that "we believe no more events older than timestamp `T` will arrive" (plus an allowed-lateness policy for stragglers).',
          'What about **Exactly-Once Processing**? Networks and consumer crashes mean **at-least-once delivery** is the norm (a consumer processes a batch, crashes right before committing its offset, restarts, and re-reads the batch). Rather than chasing magic distributed 2PC across every external API, achieve *effectively-once* outcomes via **Idempotent Sinks**—storing a unique `(partition, offset)` or `event_id` deduplication key inside the same database transaction as the state update!',
        ],
        codeBlock: {
          lang: 'sql',
          title: 'Effectively-Once Kafka Consumer via Idempotent SQL Upsert',
          code: `-- Consumer processes Kafka event (event_id = 'evt_9821', amount = 50)
-- Even if Kafka redelivers 'evt_9821' 3 times after a pod crash, balance updates ONCE:
BEGIN;
  INSERT INTO processed_events (event_id) VALUES ('evt_9821')
  ON CONFLICT (event_id) DO NOTHING;
  -- Only apply balance change if the INSERT above affected 1 row!
  UPDATE accounts SET balance = balance + 50 WHERE id = 42;
COMMIT;`,
        },
        checkpoint: {
          question: 'When should you pick Amazon SQS / RabbitMQ over Kafka?',
          answer:
            'When each message is an independent, expensive job (e.g., PDF generation, video transcoding, LLM inference) where per-message ordering doesn’t matter, you want per-message ACK/retry/DLQ, and you want to autoscale workers freely from 1 to 1,000 without partition limits.',
        },
      },
      {
        id: 'ch12-s3',
        heading: '12.3 Stream Joins: Stream-Table vs. Stream-Stream',
        lead: 'Enriching a click stream with user profiles without hammering your production DB 100,000 times/sec.',
        paragraphs: [
          'Suppose a Flink/Kafka Streams job processes 100,000 clicks/sec and needs each user’s current subscription tier. Calling your Postgres DB 100,000 times/sec over the network will melt Postgres. Instead, stream changes from Postgres into a compacted Kafka topic and load a **local embedded RocksDB table** right inside the stream processor (**Stream-Table Join**)—turning 100k network RPCs/sec into local microsecond lookups!',
        ],
      },
      {
        id: 'ch12-s4',
        heading: '12.4 Event Sourcing, CQRS & Log Compaction Mechanics',
        lead: 'Store immutable business facts (`SeatReserved`, `OrderCancelled`) rather than mutable overwrites—and compact logs so state never grows infinitely.',
        paragraphs: [
          '**Event Sourcing** stores all changes to application state as an immutable append-only sequence of domain events (like an accounting ledger: you never erase an entry; you append a refund/credit!). Unlike CDC (which captures low-level DB row diffs), Event Sourcing records *intent* at the application level, making debugging, auditing, and building brand-new read projections trivial. Pairing an event-sourced write model with separate optimized read views (Search, Redis, SQL projections) is **CQRS (Command Query Responsibility Segregation)**.',
          'If a Kafka topic keeps events forever, won’t disk fill up? For state-changelog topics (like `user-profiles`), Kafka supports **Log Compaction**: background cleaners periodically retain only the *latest* value per key (plus tombstones for deletes)—giving you an infinitely durable key-value changelog whose size scales with the number of unique keys, not total historical edits!',
        ],
      },
      {
        id: 'ch12-s5',
        heading: '12.5 All 4 Window Types, 3 Stream Joins & Flink Checkpoint Barriers',
        lead: 'Real stream processors handle arbitrary windows, stateful joins, and exact crash recovery without stopping traffic.',
        paragraphs: [
          'Beyond basic Tumbling windows, stream engines support four canonical window geometries: **Tumbling** (fixed, non-overlapping—e.g. hourly billing), **Hopping** (fixed size, overlapping hops—e.g. 5-min average updated every 1 min), **Sliding** (continuous trailing window emitted on every event), and **Session** (dynamic windows grouping one user’s activity until an inactivity gap like 30 min). Similarly, stateful joins come in three flavors: **Stream-Stream (Window Join)** (matching an ad impression with a click within 10 min), **Stream-Table (Enrichment)** (joining clicks against local RocksDB user profiles), and **Table-Table (Materialized View)** (maintaining a live join between two changing changelogs like `follows ⋈ posts`).',
          'How does **Apache Flink** recover gigabytes of local RocksDB window state after a worker crashes without losing or double-counting events? It injects **Chandy-Lamport Checkpoint Barriers** directly into the Kafka streams: operators align barriers across input partitions and asynchronously snapshot their RocksDB state + exact Kafka offsets to S3. On crash, Flink restores the latest snapshot and rewinds Kafka to those exact offsets!',
        ],
        miniLabId: 'flink-checkpoints',
      },
    ],
    tradeoffs: [
      {
        option: 'Log-Based Broker (Kafka / Redpanda)',
        bestFor: 'High-throughput event streams, replayability, multiple consumer teams, per-key ordering',
        tradeoff: 'Parallelism bounded by partition count; slow poison message blocks its partition',
        examples: 'Apache Kafka, Redpanda, AWS Kinesis, Pulsar',
      },
      {
        option: 'Queue Broker (SQS / RabbitMQ)',
        bestFor: 'Expensive unordered background jobs needing elastic worker pools & per-message retries',
        tradeoff: 'No historical replay; strict ordering lost across parallel workers',
        examples: 'Amazon SQS, RabbitMQ, Temporal / Celery queues',
      },
      {
        option: 'Idempotent Consumers + Outbox',
        bestFor: 'Achieving practical "effectively-once" side effects across databases and APIs',
        tradeoff: 'Requires deterministic idempotency keys and dedup table/TTL management',
        examples: 'Stripe `Idempotency-Key`, idempotent DB upserts',
      },
    ],
    drills: [
      {
        id: 'ch12-d1',
        tag: 'Kafka Scaling',
        prompt:
          'Your `payment-events` Kafka topic has 4 partitions and consumer lag is growing rapidly. Your team autoscales the consumer deployment from 4 pods to 16 pods, yet throughput does not increase at all. Why?',
        options: [
          'Kafka limits every topic to a maximum of 4 consumers globally',
          'Within one consumer group, each partition is assigned to at most one consumer—so 12 of the 16 pods sit idle',
          'Autoscale triggers a stop-the-world compaction on the broker',
          'Consumers must commit offsets synchronously to scale past 4 pods',
        ],
        correctIndex: 1,
        explanation:
          'Partition count is the hard ceiling on consumer parallelism within a single consumer group. To scale past 4 consumers, increase partitions (or offload unordered heavy work to a worker pool/queue).',
      },
      {
        id: 'ch12-d2',
        tag: 'Stream Ordering',
        prompt:
          'A producer publishes `OrderCreated` and `OrderCancelled` events for `order_id = 777` to a 16-partition Kafka topic WITHOUT setting a message key (round-robin partitioning). Occasionally the consumer processes `OrderCancelled` BEFORE `OrderCreated`. Why?',
        options: [
          'Kafka reverses message order inside a partition',
          'Without a partition key (`order_id`), the two events landed on DIFFERENT partitions consumed concurrently by different pods—and Kafka only guarantees order within a single partition',
          'Consumer groups read partitions in reverse offset order',
          'TCP scrambled the two messages on the same partition',
        ],
        correctIndex: 1,
        explanation:
          'Always set the partition key to the entity whose events must stay ordered (`order_id`) so all mutations for that entity land sequentially in the exact same partition.',
      },
      {
        id: 'ch12-d3',
        tag: 'Event Time vs. Processing Time',
        prompt:
          'Your real-time billing dashboard aggregates 1-minute API usage windows using Processing Time. Your Kafka consumer crashes for 8 minutes and then catches up rapidly in 30 seconds. What happens on the dashboard?',
        options: [
          'All 8 minutes of usage appear evenly distributed across their real 1-minute buckets',
          'All 8 minutes of backlogged usage slam into a single 1-minute bucket—showing a fake 8× usage spike and triggering false rate-limit/billing alerts!',
          'Kafka automatically drops messages older than 1 minute',
          'Processing Time and Event Time are identical during catch-up',
        ],
        correctIndex: 1,
        explanation:
          'Processing Time attributes backlog catch-up to "right now," distorting every time-series metric whenever lag occurs. Event-Time windowing puts every event in the minute it actually occurred.',
      },
      {
        id: 'ch12-d4',
        tag: 'Log Compaction & Bootstrap',
        prompt:
          'You launch a brand-new Kafka Streams / Flink microservice that needs the latest `user_tier` for all 10 million users in its local embedded RocksDB table before enriching live click events. How should the `user-tiers` Kafka topic be configured?',
        options: [
          '7-day time-based retention (`cleanup.policy=delete`) so old users disappear after a week',
          'Log Compaction (`cleanup.policy=compact`) keyed by `user_id` so Kafka retains the latest state for every single user indefinitely, allowing any new service to bootstrap its full local table from offset 0!',
          'Set partition count to 1 so compaction isn’t needed',
          'Use Amazon SQS instead of Kafka',
        ],
        correctIndex: 1,
        explanation:
          'Compacted topics guarantee the latest value for every key is preserved forever—making them the foundation for bootstrapping local state stores in stream-table joins.',
      },
      {
        id: 'ch12-d5',
        tag: 'Flink Checkpointing',
        prompt:
          'A stateful Flink job computing 1-hour revenue sums across 4 Kafka partitions crashes 40 minutes into the hour. How does Flink recover without losing the first 40 minutes of state or double-counting recent events?',
        options: [
          'It restarts from scratch with `sum = 0` and accepts 40 minutes of missing revenue',
          'It loads the last consistent Chandy-Lamport snapshot of RocksDB state from S3/HDFS AND rewinds Kafka consumers to the exact offsets recorded in that checkpoint barrier, replaying only the gap cleanly',
          'It runs a global Two-Phase Commit lock over all upstream mobile phones',
          'It asks ZooKeeper for the revenue total',
        ],
        correctIndex: 1,
        explanation:
          'Aligning Chandy-Lamport checkpoint barriers across input streams binds operator state snapshots to exact Kafka offsets—giving fast, consistent fault recovery.',
      },
    ],
  },
  {
    id: 13,
    part: 'Part III: Derived Data',
    title: 'A Philosophy of Streaming Systems',
    ed1Ref: '1st Ed: Ch. 12 (Data Integration / Unbundling)',
    readTime: '27 min',
    priority: 'Core for Scale',
    tagline:
      'Stop using fragile application dual writes to keep your DB, cache, and search index aligned—unbundle your architecture around one ordered source-of-truth log + CDC.',
    keywords: ['CDC', 'Debezium', 'dual writes', 'derived data', 'unbundling', 'outbox', 'materialized view', 'end-to-end', 'idempotency'],
    objectives: [
      'Understand exactly why application Dual Writes fail silently via race conditions and partial crashes.',
      'Implement reliable cross-store synchronization using Change Data Capture (CDC / Debezium) or the Transactional Outbox Pattern.',
      'Apply the End-to-End Argument for correctness (client-to-ledger idempotency & continuous auditing).',
    ],
    mentalModel: [
      'Every large-scale app maintains derived copies of its truth: Postgres (truth) → Redis (cache) + Elasticsearch (search) + Snowflake (analytics). Updating all of them via application **Dual Writes** inevitably causes permanent silent drift.',
      '**CDC (WAL tailing via Debezium)** or the **Transactional Outbox Pattern** guarantees that every downstream derived view consumes mutations in the exact single commit order of the primary database.',
      'Think of your whole company’s architecture as an **Unbundled Database**: one durable log of writes + asynchronously updated materialized views (caches, search indexes, feeds) that can be rebuilt from scratch anytime.',
    ],
    scaleTrap:
      'Two app servers concurrently update a product price (`$45` then `$35`) via Dual Writes: Postgres commits `[$45 → $35]`, while network jitter delivers `[$35 → $45]` to Elasticsearch—leaving search stuck at `$45` forever with zero errors logged.',
    simAfterSectionIndex: 1,
    simTitle: 'Dual Writes vs. CDC / Derived Data Unbundling Lab',
    simSubtitle:
      'Compare Application Dual Writes against a CDC + Event Log architecture under concurrent races and mid-flight server crashes.',
    labExperiments: [
      'Under "Application Dual Writes", click "Simulate Concurrent Race"—watch Elasticsearch and Analytics silently drift to `$45` while Postgres sits at `$35`!',
      'Still under Dual Writes, click "Crash Mid-Flight"—watch Postgres & Redis update to `$29` while Search and Analytics stay frozen at stale prices.',
      'Switch to "CDC + Event Log (Unbundled)" and trigger BOTH "Concurrent Race" and "Crash Mid-Flight"—watch the ordered WAL/Kafka log converge all 4 datastores cleanly!',
    ],
    sections: [
      {
        id: 'ch13-s1',
        heading: '13.1 Why Dual Writes Are a Ticking Time Bomb',
        lead: 'Writing to Postgres and then writing to Redis or Elasticsearch inside an HTTP handler looks simple—until real concurrency hits.',
        paragraphs: [
          'Every engineer writes Dual Writes early in their career: `await db.updatePrice(id, price); await elastic.index(id, price);`. At low traffic it seems to work fine. At scale, it breaks in two unfixable ways:',
          '**1. Concurrent Ordering Race:** Request 1 sets price `$45`; Request 2 sets price `$35` 2ms later. Postgres applies `$45` then `$35` (final = `$35`), while network jitter delivers Request 2 to Elasticsearch *before* Request 1 (final = `$45`). Neither request threw an error—your database and search index are now permanently corrupted!',
          '**2. Partial Failure:** Your pod commits `$29` to Postgres, then gets OOM-killed or loses network connectivity before the Elasticsearch call runs. Without a durable log or reconciliation job, Elasticsearch shows the wrong price forever.',
        ],
      },
      {
        id: 'ch13-s2',
        heading: '13.2 Change Data Capture (CDC) & The Transactional Outbox',
        lead: 'Make ONE system the leader that defines write order, and derive every other datastore asynchronously from its commit log.',
        paragraphs: [
          '**Change Data Capture (CDC)** (e.g., Debezium reading PostgreSQL’s logical replication WAL or MySQL’s binlog) taps directly into the primary database’s internal write-ahead log and emits every committed row change as an ordered event into Kafka. Every downstream consumer (Search indexer, Cache invalidator, Analytics sink) reads that exact ordered stream—completely eliminating race conditions and partial-failure drift!',
          'If you want clean domain events (like `OrderPlaced` rather than raw internal SQL table schemas), use the **Transactional Outbox Pattern**: inside the *same* local ACID database transaction that inserts the `orders` row, also insert an event row into an `outbox` table. A relay (or Debezium tailing ONLY the `outbox` table) publishes those committed rows to Kafka and marks/prunes them.',
        ],
        codeBlock: {
          lang: 'sql',
          title: 'Transactional Outbox Pattern (100% Atomic DB Write + Event Publish)',
          code: `-- Single local ACID transaction — either BOTH commit or NEITHER commits!
BEGIN;
  UPDATE products SET price_cents = 2900 WHERE id = 42;

  INSERT INTO outbox_events (aggregate_id, event_type, payload)
  VALUES ('prod:42', 'ProductPriceChanged', '{"id":42,"price_cents":2900}');
COMMIT;
-- Debezium tails outbox_events -> Kafka (key='prod:42') -> ES, Redis, Warehouse!`,
        },
        diagram: {
          title: 'The Unbundled Database: Single Commit Log Feeding Derived Views',
          caption: 'Click any stage to inspect how CDC/Outbox keeps multiple specialized datastores synchronized.',
          height: 225,
          nodes: [
            {
              id: 'oltp',
              label: 'Primary DB + Outbox',
              sublabel: 'Single Commit Order',
              x: 18,
              y: 80,
              w: 170,
              h: 68,
              tone: 'violet',
              detail: 'The one authoritative leader. Local ACID transactions serialize concurrent edits into a single total WAL commit order.',
            },
            {
              id: 'cdc',
              label: 'Debezium CDC',
              sublabel: 'Tails Postgres WAL',
              x: 248,
              y: 80,
              w: 146,
              h: 68,
              tone: 'amber',
              detail: 'Reads committed WAL entries sequentially with near-zero load on primary queries and publishes to Kafka.',
            },
            {
              id: 'kafka',
              label: 'Event Log (Kafka)',
              sublabel: 'Partitioned by ID',
              x: 468,
              y: 80,
              w: 150,
              h: 68,
              tone: 'accent',
              detail: 'Buffers ordered change events durably so slow or crashed downstream consumers resume cleanly from their last offset.',
            },
            {
              id: 'es',
              label: 'Search (ES)',
              sublabel: 'Derived View',
              x: 696,
              y: 16,
              w: 166,
              h: 56,
              tone: 'emerald',
              detail: 'Applies changes in exact commit order. Can be completely rebuilt from a snapshot + Kafka replay anytime.',
            },
            {
              id: 'redis',
              label: 'Cache (Redis)',
              sublabel: 'Invalidation / Update',
              x: 696,
              y: 86,
              w: 166,
              h: 56,
              tone: 'emerald',
              detail: 'Invalidates or updates cached keys cleanly whenever the primary record commits—even if updated by a batch job!',
            },
            {
              id: 'dw',
              label: 'Lakehouse (S3)',
              sublabel: 'Iceberg / Analytics',
              x: 696,
              y: 156,
              w: 166,
              h: 56,
              tone: 'emerald',
              detail: 'Ingests full immutable change history into Parquet/Iceberg for historical BI and ML training.',
            },
          ],
          edges: [
            { from: 'oltp', to: 'cdc', label: 'WAL', tone: 'violet' },
            { from: 'cdc', to: 'kafka', label: 'Ordered', tone: 'amber' },
            { from: 'kafka', to: 'es', tone: 'emerald' },
            { from: 'kafka', to: 'redis', tone: 'emerald' },
            { from: 'kafka', to: 'dw', tone: 'emerald' },
          ],
        },
        checkpoint: {
          question: 'Why does the Transactional Outbox Pattern beat calling `kafka.send()` directly inside your Postgres `BEGIN ... COMMIT` block?',
          answer:
            'Because Postgres and Kafka don’t share an atomic transaction! If `kafka.send()` succeeds and then `COMMIT` fails (or vice versa), you emit ghost events for rolled-back transactions—or drop events for committed ones.',
        },
      },
      {
        id: 'ch13-s3',
        heading: '13.3 End-to-End Correctness & Continuous Auditing',
        lead: 'Low-level guarantees (TCP checksums, Kafka exactly-once) never replace end-to-end idempotency and verification.',
        paragraphs: [
          'Even if Kafka and Postgres were 100% bug-free, a user on flaky subway Wi-Fi can double-tap "Pay" and submit two HTTP requests. True correctness requires carrying an **end-to-end idempotency token** all the way from the client UI through every service and queue into the final database unique constraint.',
          'Finally, assume bugs and hardware bit-rot will eventually happen: mission-critical systems run **continuous auditing / reconciliation** (e.g., double-entry ledgers verifying debits == credits, or comparing derived search counts against primary DB counts) so silent corruption turns into an immediate loud alert.',
        ],
      },
      {
        id: 'ch13-s4',
        heading: '13.4 Lambda vs. Kappa Architecture & Turning the Database Inside Out',
        lead: 'Maintaining two completely separate codebases (Batch + Stream) for the same business logic guarantees subtle divergence.',
        paragraphs: [
          'Early big-data platforms used **Lambda Architecture**: a fast, approximate Stream layer (Storm) serving recent minutes alongside an accurate Batch layer (MapReduce/Spark) recomputing history nightly—and a serving layer merging both. The operational pain was brutal: every business rule had to be implemented, tested, and debugged TWICE in two different engines!',
          '**Kappa Architecture** (championed by Jay Kreps & Martin Kleppmann) simplifies this: treat everything as a single immutable partitioned log (Kafka/Pulsar + tiered S3 storage) and run ONE unified stream/batch engine (Flink/Beam). Need to fix a bug or build a brand-new read view? Simply deploy `v2` of the stream processor starting from offset `0` (replay history!), let it catch up to real time, and flip traffic over—literally **turning the database inside out** where the log is the WAL and every microservice/cache/search index is a materialized view!',
        ],
      },
      {
        id: 'ch13-s5',
        heading: '13.5 Uniqueness Constraints & Linearizable Checks in Streaming Systems',
        lead: 'Asynchronous event streams solve 95% of scale problems—but some business invariants still require a synchronous linearizable check.',
        paragraphs: [
          'Can you build *everything* with pure asynchronous event streams? Think about **uniqueness constraints**: two users simultaneously trying to register username `"maco"`, or two buyers trying to purchase the very last concert seat `Row A, Seat 1`, or spending the last `$50` in an account. Pure async streams cannot reject the second request synchronously before both users get an HTTP 200!',
          'DDIA shows two clean patterns for uniqueness in streaming architectures: (1) **Partitioned Single-Writer Serialization**: route all requests for username `"maco"` (hashed by username!) to ONE single partition/leader processor that checks its local RocksDB state synchronously in microseconds—giving linearizable uniqueness per key at huge horizontal scale! (2) **Optimistic Reservation + Compensating Apology**: when rare conflicts are acceptable in business terms (airline seats, e-commerce stock), accept the order fast and issue an automatic refund/apology if a downstream reconciliation detects overselling.',
        ],
        checkpoint: {
          question: 'How does hashing username-registration requests by `username` onto a single-threaded partition leader avoid global distributed locks?',
          answer:
            'Because two concurrent requests for `"maco"` ALWAYS land on the exact same single-threaded partition leader, they are serialized locally in RAM/RocksDB in <1ms—while registrations for `"alice"` and `"bob"` scale across hundreds of independent partitions in parallel!',
        },
      },
      {
        id: 'ch13-s6',
        heading: '13.6 Microservice Dataflow vs. Shared Databases',
        lead: 'Integrating microservices via a shared SQL database creates invisible schema coupling; integrating via versioned event streams creates clean team boundaries.',
        paragraphs: [
          'When 8 teams all query the same Postgres tables directly, nobody can rename a column or change an index without breaking 5 unknown downstream services. Exposing data across bounded contexts via **versioned domain event streams** (with Schema Registry compatibility enforcement) lets each team own its internal storage engine freely while downstream teams materialize the exact read views they need independently.',
        ],
      },
    ],
    tradeoffs: [
      {
        option: 'Application Dual Writes',
        bestFor: 'Quick throwaway prototypes where silent drift is harmless',
        tradeoff: 'Race conditions + partial failures cause permanent inconsistency across stores',
        examples: 'Writing directly to Postgres + Redis + ES in one HTTP handler',
      },
      {
        option: 'CDC (WAL Tailing) / Transactional Outbox',
        bestFor: 'Production sync of Search, Cache invalidation, Analytics, and microservices',
        tradeoff: 'Eventual consistency (typically milliseconds–seconds lag) + connector/Kafka ops',
        examples: 'Debezium + Kafka, DynamoDB Streams, Postgres Logical Replication',
      },
      {
        option: 'End-to-End Idempotency + Auditing',
        bestFor: 'Financial & mission-critical systems verifying derived state matches truth',
        tradeoff: 'Extra verification pipelines, but catches silent corruption early',
        examples: 'Stripe Idempotency Keys, double-entry ledgers, reconciliation jobs',
      },
    ],
    drills: [
      {
        id: 'ch13-d1',
        tag: 'Dual-Write Drift',
        prompt:
          'An e-commerce API updates product price in PostgreSQL, then calls Elasticsearch to update the search index. Under high load, two price edits (`$50` then `$40`) hit two app servers simultaneously. Postgres ends up at `$40`, while Elasticsearch ends up stuck at `$50`. What caused this and what fixes it structurally?',
        options: [
          'Elasticsearch lacks ACID transactions; add a `sleep(100ms)` between updates',
          'Classic dual-write race condition (different interleaving order across two independent systems); fix by capturing ordered writes via CDC / Transactional Outbox through a partitioned log',
          'PostgreSQL dropped the second update due to MVCC',
          'Switching from HTTP to gRPC eliminates out-of-order writes between two services',
        ],
        correctIndex: 1,
        explanation:
          'Without one shared write order, concurrent app servers apply updates in opposite orders across stores. CDC / Outbox guarantees every derived view replays mutations in the primary’s exact commit order.',
      },
      {
        id: 'ch13-d2',
        tag: 'Transactional Outbox',
        prompt:
          'Why is inserting a row into an `outbox` table inside the SAME Postgres transaction as your business write safer than calling `await kafka.publish()` right after `COMMIT`?',
        options: [
          'Kafka cannot be called from application code',
          'If the app crashes right after Postgres `COMMIT` and before `kafka.publish()`, the event is permanently lost; with an Outbox row committed atomically in Postgres, the CDC relay guarantees eventual delivery even after crashes',
          'Outbox tables are stored in RAM only',
          'Calling `kafka.publish()` locks the entire Postgres database',
        ],
        correctIndex: 1,
        explanation:
          'Because the business mutation and outbox row commit atomically in one local ACID transaction, crashes between DB commit and Kafka publish can never silently drop events.',
      },
      {
        id: 'ch13-d3',
        tag: 'End-to-End Argument',
        prompt:
          'Your backend uses Kafka transactional producers (`enable.idempotence=true`) and `SERIALIZABLE` Postgres transactions, yet a customer gets charged twice when their phone loses signal and retries `POST /checkout`. Why did infrastructure "exactly-once" fail?',
        options: [
          'Kafka lost the transaction log',
          'The duplicate originated OUTSIDE the backend (two separate client HTTP requests), proving correctness requires an end-to-end client-generated `Idempotency-Key` checked at the final ledger',
          'Postgres `SERIALIZABLE` does not enforce primary keys',
          'HTTPS disables retries on mobile networks',
        ],
        correctIndex: 1,
        explanation:
          'Per Saltzer/Reed/Clark’s End-to-End Argument (highlighted in DDIA), lower-level broker guarantees cannot deduplicate two distinct upstream HTTP retries—only an end-to-end idempotency key does.',
      },
      {
        id: 'ch13-d4',
        tag: 'Lambda vs. Kappa',
        prompt:
          'Your analytics team currently maintains a Spark Scala batch pipeline for historical revenue AND a separate Python stream pipeline for live revenue—and the two numbers constantly disagree by 2–4%. What is the core benefit of migrating to **Kappa Architecture**?',
        options: [
          'Kappa deletes historical data after 1 hour',
          'A single unified stream engine (e.g., Flink) runs ONE codebase for both live processing and historical replay from a durable log/tiered storage—eliminating dual-codebase logic drift',
          'Kappa replaces Kafka with manual CSV uploads',
          'Kappa forbids derived views',
        ],
        correctIndex: 1,
        explanation:
          'Eliminating duplicate batch-vs-stream business logic removes the #1 source of metric drift while preserving full historical backfill capability.',
      },
      {
        id: 'ch13-d5',
        tag: 'Streaming Uniqueness',
        prompt:
          'You are building a high-scale ticket booking service where 50,000 fans race for 10,000 numbered seats (`seat_id`). How can a partitioned streaming architecture guarantee NO seat is ever double-sold without a single global bottleneck?',
        options: [
          'Partition booking requests by `user_id` randomly',
          'Partition booking requests by `seat_id` so every request for Seat A-12 lands sequentially on the exact same partition leader, which checks & claims Seat A-12 atomically in local state before emitting `SeatReserved`',
          'Use eventual consistency with Last-Write-Wins timestamps',
          'Check seat availability in browser `localStorage`',
        ],
        correctIndex: 1,
        explanation:
          'Partitioning by the contended resource key (`seat_id`) gives linearizable per-seat uniqueness locally on 1 shard while scaling horizontally across thousands of different seats!',
      },
    ],
  },
  {
    id: 14,
    part: 'Part III: Derived Data',
    title: 'Doing the Right Thing',
    ed1Ref: '1st Ed: Ch. 12 (Ethics & Correctness — Expanded in 2nd Ed.)',
    readTime: '23 min',
    priority: 'Deep Dive',
    tagline:
      'At massive scale, data pipelines affect millions of real lives—making data minimization, feedback-loop guardrails, and privacy-by-design (crypto-shredding) core architecture decisions.',
    keywords: ['ethics', 'privacy', 'feedback loop', 'auditability', 'GDPR', 'crypto-shredding', 'data minimization', 'bias'],
    objectives: [
      'Spot self-reinforcing algorithmic feedback loops in ranking, credit, hiring, and fraud systems.',
      'Treat raw PII as a toxic asset by designing retention TTLs, access scoping, and data minimization upfront.',
      'Reconcile immutable event logs and backups with GDPR/CCPA "Right to Erasure" using Crypto-Shredding.',
    ],
    mentalModel: [
      '**Self-reinforcing feedback loops**: when a predictive model’s decisions shape what future training data gets collected, small initial biases amplify exponentially unless you deliberately measure and introduce exploration.',
      '**Data is a toxic asset as well as a valuable one**: hoarding unencrypted PII "just in case" expands breach blast radius, compliance exposure, and storage bills.',
      'Immutable logs clash with user deletion rights (GDPR/CCPA). Architecturally solve this cleanly via **Crypto-Shredding** (per-user KMS keys) + compacted tombstones.',
    ],
    scaleTrap:
      'Dumping raw emails, addresses, and payment metadata into immutable 7-year Kafka archives and 240 TB S3 Parquet lakes—turning a single GDPR deletion request or security audit into an impossible rewrite.',
    simAfterSectionIndex: 1,
    simTitle: 'Feedback Loop Amplification & Crypto-Shredding Simulator',
    simSubtitle:
      'Watch a tiny 6% historical skew spiral into near-total exclusion over retraining cycles, then test GDPR erasure on a 240 TB immutable archive via Crypto-Shredding.',
    labExperiments: [
      'Under "Feedback Loop Amplification", set Retraining Cycles to `8` with "Unchecked Exploitation"—watch a 56%/44% starting split snowball into >90%/10% exclusion!',
      'Switch Model Policy to "Exploration + Fairness Audit"—watch controlled exploration recover true 50%/50% parity.',
      'Switch to the "GDPR Erasure (Crypto-Shredding)" tab and click "Execute GDPR Delete (User #42)" under Plaintext vs. Crypto-Shredding to see zero-rewrite archive erasure!',
    ],
    sections: [
      {
        id: 'ch14-s1',
        heading: '14.1 Predictive Analytics, Bias & Feedback Loops',
        lead: 'Algorithms don’t just observe the world—at massive scale, their predictions actively reshape the world they measure.',
        paragraphs: [
          'When a platform scores millions of users for fraud risk, loan eligibility, job recommendations, or content ranking, errors are no longer rare edge cases—even a 1% false-positive rate wrongly locks out 100,000 real people on a 10M-user platform, often with zero human recourse.',
          'Worse, predictive systems trained on historical outcomes suffer **self-reinforcing feedback loops**: if a hiring or lending model slightly favors Group A over Group B, Group A receives more opportunities and generates more positive training examples, while Group B’s counterfactual outcomes are never observed. Over retraining cycles, a tiny historical bias amplifies into near-total systemic exclusion.',
          'Architecturally, healthy large-scale ML pipelines build in: (1) **recourse and human override paths** for automated rejections, (2) **controlled exploration / randomized holdouts** to measure counterfactual outcomes, and (3) **continuous fairness & drift monitoring** alongside latency and error dashboards.',
        ],
      },
      {
        id: 'ch14-s2',
        heading: '14.2 Privacy by Design, Minimization & Crypto-Shredding',
        lead: 'The safest PII in a breach is the PII you never stored—and the second safest is PII encrypted with a deletable per-user key.',
        paragraphs: [
          'Classic startups log entire HTTP request bodies straight into S3 and Kafka "in case we need it later." At massive scale, data you don’t need is pure liability: breaches leak it, regulations (GDPR/CCPA) fine you for holding it past its purpose, and deleting one user from immutable Parquet files costs thousands in Spark rewrites.',
          'Two clean architectural patterns solve this at scale: (1) **Data Minimization & PII Isolation**—keep analytics events strictly pseudonymous (`user_hash` + event metrics) and store PII in a single tightly audited Vault service with automatic retention TTLs. (2) **Crypto-Shredding**—whenever PII *must* appear inside an immutable event log or backup, encrypt each user’s PII fields using a dedicated per-user Data Encryption Key (DEK) stored in KMS/Vault. Fulfilling a GDPR erasure request becomes a single `DELETE key_user_42` call—instantly rendering every historical record across Kafka and 5-year S3 backups permanently unreadable while keeping aggregate analytics (`SUM(amount)`) intact!',
        ],
        codeBlock: {
          lang: 'ts',
          title: 'Crypto-Shredding Pattern for Immutable Event Streams',
          code: `// On event emit: keep analytics fields plaintext, encrypt PII with user's DEK
const userKey = await kms.getOrCreateUserKey(user.id);
await kafka.publish('orders', {
  orderId: order.id,
  amountCents: order.amountCents,       // Safe for aggregate revenue analytics!
  country: order.country,
  encryptedPii: aesGcmEncrypt(userKey, { email: user.email, address: order.addr }),
});

// On GDPR "Right to Erasure": 1 fast call, ZERO terabytes of S3 rewritten!
await kms.destroyUserKey(user.id);`,
        },
        diagram: {
          title: 'Privacy-First Event Pipeline Architecture',
          caption: 'Click any component to see how PII isolation and crypto-shredding protect both compliance and analytics.',
          height: 210,
          nodes: [
            {
              id: 'ingest',
              label: 'PII Scrubber',
              sublabel: 'Minimize at Edge',
              x: 16,
              y: 68,
              w: 156,
              h: 72,
              tone: 'accent',
              detail: 'Strips unnecessary sensitive headers/tokens before logs ever touch disk or Kafka.',
            },
            {
              id: 'kms',
              label: 'Per-User Key Store',
              sublabel: 'KMS / Vault DEKs',
              x: 266,
              y: 68,
              w: 152,
              h: 72,
              tone: 'coral',
              detail: 'Stores one encryption key per user. Deleting this key fulfills GDPR erasure across all immutable backups instantly.',
              failureMode: 'Accidental key deletion is irreversible—protect delete APIs with strict auth and audit logs.',
            },
            {
              id: 'archive',
              label: 'Immutable Archive',
              sublabel: 'Kafka + S3 Parquet',
              x: 508,
              y: 68,
              w: 154,
              h: 72,
              tone: 'emerald',
              detail: 'Holds plaintext aggregate metrics + ciphertext PII blobs. Never needs costly full-lake rewrites on user deletion.',
            },
            {
              id: 'ttl',
              label: 'TTL Lifecycle',
              sublabel: 'Auto-Expire Logs',
              x: 732,
              y: 68,
              w: 134,
              h: 72,
              tone: 'violet',
              detail: 'Automatically purges raw debug/click logs after 30–90 days, shrinking breach blast radius and storage bills.',
            },
          ],
          edges: [
            { from: 'ingest', to: 'kms', label: 'Encrypt PII', tone: 'coral' },
            { from: 'kms', to: 'archive', label: 'Ciphertext', tone: 'emerald' },
            { from: 'archive', to: 'ttl', label: 'Expire', dashed: true, tone: 'violet' },
          ],
        },
        checkpoint: {
          question: 'Why does Crypto-Shredding still let your finance team accurately calculate last year’s total revenue after 10,000 users exercise GDPR deletion?',
          answer:
            'Because only the personal identifying fields (`email`, `name`, `address`) are encrypted under the user’s key—non-personal business facts (`amount_cents`, `date`, `country`, `product_id`) remain readable for aggregate financial reporting!',
        },
      },
      {
        id: 'ch14-s3',
        heading: '14.3 Consent, Freedom of Choice & Predictive Profiling Risks',
        lead: 'A 40-page "Click Agree or Leave" banner is not meaningful consent—and combining harmless datasets reconstructs deeply sensitive profiles.',
        paragraphs: [
          'As DDIA emphasizes, privacy is not about "having something to hide"—it is about **agency over who knows what about you**. Even if you never collect sensitive attributes (health, political beliefs, income) explicitly, predictive models trained on behavioral traces (location pings, purchase timestamps, click graphs) infer them with startling accuracy—and once data is copied to third-party data brokers, users lose all visibility and control.',
          'Strong engineering cultures enforce **purpose limitation** in code: tagging every data column with its allowed purpose (`billing`, `security`, `analytics`, `ads`) in the schema registry so an ad-targeting pipeline is *structurally blocked at CI/runtime* from reading phone numbers collected strictly for 2FA security!',
        ],
      },
      {
        id: 'ch14-s4',
        heading: '14.4 Algorithmic Accountability, Explainability & Adversarial Auditing',
        lead: 'If an automated system denies someone housing, credit, or their livelihood, "the neural net said 0.87" is an engineering failure.',
        paragraphs: [
          'When automated pipelines make high-stakes decisions, engineers must design **auditability and recourse** directly into the data architecture: (1) **Decision Provenance Logs** recording the exact model version, input features, and top contributing factors behind every rejection so humans can review appeals; (2) **Disparate-Impact & Calibration Dashboards** sliced across demographics/regions in production—not just aggregate AUC on a static test set; and (3) **Independent Adversarial Testing** (red-teaming edge cases and failure modes before launch).',
          'At massive scale, software engineers are no longer just optimizing latency and throughput—we are building civic and economic infrastructure. Applying the exact same rigor to data minimization, auditability, and human recourse that we apply to Raft consensus and `p99` SLAs is what separates responsible Staff-level engineering from reckless scale.',
        ],
      },
    ],
    tradeoffs: [
      {
        option: 'Collect-Everything Raw Logs',
        bestFor: 'Never recommended for PII; only acceptable for strictly scrubbed, short-TTL telemetry',
        tradeoff: 'Massive breach liability, high storage bills, painful regulatory deletion',
        examples: 'Unscrubbed debug HTTP dumps written straight to S3',
      },
      {
        option: 'Crypto-Shredding (Per-User KMS Key)',
        bestFor: 'Event-sourced / immutable logs that must honor user erasure cleanly at petabyte scale',
        tradeoff: 'Key management service (KMS) overhead + decryption lookup latency when reading PII',
        examples: 'Per-user DEK in Vault/KMS; deleting key renders archived PII permanently unreadable',
      },
      {
        option: 'Auditable / Verifiable Pipelines',
        bestFor: 'Payments, healthcare, compliance-heavy systems needing proof of integrity',
        tradeoff: 'Extra verification overhead, but turns silent data corruption into loud alerts',
        examples: 'Double-entry ledgers, cryptographic hash chains, reconciliation monitors',
      },
    ],
    drills: [
      {
        id: 'ch14-d1',
        tag: 'GDPR & Immutability',
        prompt:
          'Your platform uses an immutable event log (Kafka + 5-year S3 Parquet archive) as its source of truth. Legal tells you the system must support GDPR "Right to Erasure" for any user within 30 days without rewriting terabytes of immutable Parquet archives every week. What is the cleanest architectural pattern?',
        options: [
          'Stop storing event logs altogether and only keep mutable SQL rows',
          'Keep PII isolated and encrypted with a per-user encryption key (crypto-shredding), so deleting the user’s key renders their archived PII permanently unreadable',
          'Run a full Spark rewrite across all 5 years of S3 files on every single deletion request',
          'Ignore archives because GDPR only applies to live production databases',
        ],
        correctIndex: 1,
        explanation:
          'Crypto-shredding lets you keep immutable event logs and financial aggregates intact while making deleted users’ archived PII cryptographically unrecoverable in milliseconds.',
      },
      {
        id: 'ch14-d2',
        tag: 'Feedback Loops',
        prompt:
          'Your automated fraud-detection model blocks transactions scoring >0.80 and retrains weekly using ONLY confirmed outcomes from transactions that were allowed through. Over 6 months, legitimate users from a newly launched region get blocked at a 40% false-positive rate. Why?',
        options: [
          'Your B-Tree index became fragmented',
          'A classic selection-bias feedback loop: blocked transactions never produce ground-truth outcomes, so the model never learns it was wrong without controlled exploration / human review holdouts',
          'Kafka dropped the region’s events',
          'The training dataset was stored in Avro instead of Parquet',
        ],
        correctIndex: 1,
        explanation:
          'When a model’s decisions prevent you from observing counterfactual outcomes, errors compound unchecked. Adding small audited holdout/review slices breaks the feedback loop.',
      },
      {
        id: 'ch14-d3',
        tag: 'Data Minimization',
        prompt:
          'A service logs the full incoming JSON request payload (including `Authorization` headers, emails, and home addresses) to Elasticsearch for 1 year to "help debugging." What is the highest-leverage engineering improvement?',
        options: [
          'Double the Elasticsearch cluster size',
          'Scrub/redact credentials and PII at the structured logger boundary, log correlation IDs instead of raw PII, and set a strict 14–30 day retention TTL on debug logs',
          'Move the same raw logs into Redis',
          'Base64-encode the logs so they look encrypted',
        ],
        correctIndex: 1,
        explanation:
          'Base64 is NOT encryption. Redacting sensitive fields at emission time and enforcing short retention TTLs dramatically shrinks security blast radius and operational cost.',
      },
      {
        id: 'ch14-d4',
        tag: 'Purpose Limitation in Code',
        prompt:
          'Users gave their phone number strictly for SMS two-factor authentication (2FA). Six months later, a growth engineer accidentally joins the `users` table in the data warehouse to run a marketing SMS campaign. What architectural guardrail prevents this structurally?',
        options: [
          'Send a yearly reminder email asking engineers to be careful',
          'Schema-level data classification & purpose-limitation enforcement (tagging `phone_2fa` as `purpose=security_only` with automated access control / column masking so analytics & marketing roles cannot query it)',
          'Store phone numbers in reverse string order',
          'Turn off SQL joins in the data warehouse',
        ],
        correctIndex: 1,
        explanation:
          'Policy docs fail at scale; enforcing purpose tags and column-level access controls directly in the data catalog/schema prevents accidental misuse by construction.',
      },
      {
        id: 'ch14-d5',
        tag: 'Algorithmic Recourse',
        prompt:
          'Your platform’s automated account-suspension model bans 0.3% of accounts daily (~15,000 real users/day). Support agents have no way to see WHY an account was banned and cannot override false positives. What two architectural capabilities from DDIA Ch. 14 are missing?',
        options: [
          'Higher Kafka replication factor and Bloom filters',
          'Decision provenance logging (recording model version + top trigger reasons) and a human-in-the-loop appeal/override workflow that feeds corrected labels back into training',
          'Switching from Postgres to MongoDB',
          'Increasing API rate limits',
        ],
        correctIndex: 1,
        explanation:
          'At massive scale even a tiny 0.3% false-positive rate harms thousands of real people daily. Explainable decision logs + human recourse + feedback-label correction are mandatory production infrastructure.',
      },
    ],
  },
];

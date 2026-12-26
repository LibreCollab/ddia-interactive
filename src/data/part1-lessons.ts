import { ChapterData } from './types';

export const PART1_CHAPTERS: ChapterData[] = [
  {
    id: 1,
    part: 'Part I: Foundations',
    title: 'Trade-Offs in Data Systems Architecture',
    ed1Ref: '1st Ed: Ch. 1 (Expanded)',
    readTime: '26 min',
    priority: 'Core for Scale',
    tagline:
      'Every data system is a composition of specialized components bound by hard trade-offs—and at scale, tail latency amplification punishes every extra network hop.',
    keywords: ['tail latency', 'p99', 'fan-out', 'hedged requests', 'cloud', 'object storage', 'architecture', 'disaggregation'],
    objectives: [
      'Understand why modern apps compose databases, caches, search indexes, and queues into one logical data system.',
      'Calculate tail latency amplification across parallel fan-out requests and neutralize it with hedged requests.',
      'Reason about cloud-native disaggregation (compute separated from durable object storage like S3/GCS) vs. shared-nothing nodes.',
    ],
    mentalModel: [
      'Averages hide outages. Always reason in percentiles (`p50`, `p95`, `p99`, `p99.9`)—your biggest, highest-value accounts hit the tail disproportionately often.',
      'Tail latency amplification: when one user request fans out to `N` parallel backend calls, end-to-end latency equals `max(call_1 ... call_N)`. Even a 1% slow backend produces ~40% slow end-user pages at `N = 50`.',
      'Modern cloud systems decouple stateless compute from elastic object storage (S3/GCS), trading a few milliseconds of local NVMe latency for instant scaling and cheap durability.',
    ],
    scaleTrap:
      'A microservice with a 15ms p50 and 250ms p99 looks spotless on its own dashboard—until an API gateway fans out to 40 shards in parallel and turns 33% of all user requests into slow p99 failures.',
    simAfterSectionIndex: 1,
    simTitle: 'Tail Latency & Fan-Out Amplification Lab',
    simSubtitle:
      'Experiment with parallel backend fan-out, single-call slow probability, and Hedged Requests to watch the `1 - (1 - p)^N` law in action.',
    labExperiments: [
      'Set Fan-Out to 40 calls with 1.5% slow tail and Hedged OFF. Click "Fire Page Request" 5 times—notice how often a single red straggler ruins the whole page.',
      'Keep Fan-Out at 40 and toggle Hedged Requests ON. Watch P(End-to-End Slow) drop from ~45% to <1% for only ~1.5% extra backend traffic.',
      'Drop Fan-Out to 5 vs. 50 to see why reducing unnecessary microservice chatter beats micro-optimizing single-service p50.',
    ],
    sections: [
      {
        id: 'ch1-s1',
        heading: '1.1 From Single Database to Composed Data Systems',
        lead: 'No single storage engine can be fast at OLTP writes, full-text search, caching, and petabyte analytics simultaneously.',
        paragraphs: [
          'At small scale, a single PostgreSQL instance handles almost everything cleanly. As traffic, data volume, and product features grow, workloads diverge: low-latency point lookups fight with full-text search, heavy analytics scans evict hot OLTP pages from RAM, and sudden traffic spikes hammer primary disk IOPS.',
          'Rather than waiting for one mythical database that excels at everything, modern architectures compose specialized tools—an OLTP database as the system of record, Redis for sub-millisecond hot reads, Elasticsearch for inverted-index search, and Kafka + object storage for event streams and analytics. As an application engineer, you are no longer just using a database—you are building a custom distributed data system out of smaller pieces.',
          'That composition introduces the central question of this entire book: how do you keep all those derived copies consistent, fast, and reliable when machines crash, networks delay packets, and traffic spikes 10x overnight?',
        ],
        diagram: {
          title: 'Modern Composed Data System Architecture',
          caption: 'Click any component to inspect its role and failure mode at 100x scale, or step through a live request flow.',
          height: 274,
          nodes: [
            {
              id: 'client',
              label: 'Client / Edge',
              sublabel: 'Mobile / Web / CDN',
              x: 16,
              y: 108,
              w: 136,
              h: 58,
              tone: 'neutral',
              detail: 'Terminates TLS, absorbs static traffic at CDN edge, and enforces timeouts + idempotency keys.',
              failureMode: 'Missing client timeouts or aggressive blind retries can trigger a fleet-wide retry storm.',
            },
            {
              id: 'api',
              label: 'Stateless API',
              sublabel: 'Orchestrator Tier',
              x: 216,
              y: 108,
              w: 136,
              h: 58,
              tone: 'accent',
              detail: 'Horizontally scalable compute that coordinates auth, cache lookups, DB writes, and fan-out reads.',
              failureMode: 'Fanning out to 30+ downstream calls amplifies tail latency and risks cascading thread-pool exhaustion.',
            },
            {
              id: 'cache',
              label: 'Redis Cache',
              sublabel: '< 1 ms hot reads',
              x: 446,
              y: 14,
              w: 150,
              h: 56,
              tone: 'emerald',
              detail: 'In-memory key-value store shielding the primary DB from repetitive reads (often absorbs 90–99% of read QPS).',
              failureMode: 'Cache stampede (thundering herd) when a popular key expires and 5,000 requests hit the DB simultaneously.',
            },
            {
              id: 'db',
              label: 'Primary OLTP DB',
              sublabel: 'System of Record',
              x: 446,
              y: 109,
              w: 150,
              h: 56,
              tone: 'violet',
              detail: 'Durable ACID store (e.g., Postgres / DynamoDB) that enforces invariants and owns canonical state.',
              failureMode: 'Connection exhaustion, lock contention, or disk I/O saturation under unexpected write spikes.',
            },
            {
              id: 'log',
              label: 'Event Log (Kafka)',
              sublabel: 'Durable Stream',
              x: 446,
              y: 206,
              w: 150,
              h: 56,
              tone: 'amber',
              detail: 'Append-only partitioned log decoupling writes from downstream indexing, billing, and analytics pipelines.',
              failureMode: 'Consumer lag buildup if downstream workers stall or topic has too few partitions to parallelize.',
            },
            {
              id: 'derived',
              label: 'Search & Lake',
              sublabel: 'ES + S3 Parquet',
              x: 702,
              y: 158,
              w: 162,
              h: 58,
              tone: 'emerald',
              detail: 'Derived read views updated asynchronously from the event log: Elasticsearch for full-text, S3/Iceberg for OLAP.',
              failureMode: 'Eventual consistency lag or silent drift if fed by fragile dual writes instead of CDC/Outbox.',
            },
          ],
          edges: [
            { from: 'client', to: 'api', label: 'HTTPS' },
            { from: 'api', to: 'cache', label: 'GET hot', tone: 'emerald' },
            { from: 'api', to: 'db', label: 'ACID write', tone: 'violet' },
            { from: 'db', to: 'log', label: 'CDC / WAL', dashed: true, tone: 'amber' },
            { from: 'log', to: 'derived', label: 'Async stream', tone: 'emerald' },
          ],
          walkthroughSteps: [
            {
              title: 'Fast Read Path (Cache Hit)',
              activeNodeIds: ['client', 'api', 'cache'],
              explanation: '95%+ of read requests hit `Redis Cache` in <1ms without touching the primary database—keeping p99 tight and DB CPU low.',
            },
            {
              title: 'Authoritative Write Path',
              activeNodeIds: ['client', 'api', 'db'],
              explanation: 'Mutations write strictly to the `Primary OLTP DB` (single source of truth) with transactional integrity rather than dual-writing everywhere.',
            },
            {
              title: 'Asynchronous Derived Updates',
              activeNodeIds: ['db', 'log', 'derived'],
              explanation: 'Change Data Capture tails the DB WAL into `Kafka`, updating `Search & Lake` reliably in commit order without slowing down the user’s HTTP response.',
            },
          ],
        },
      },
      {
        id: 'ch1-s2',
        heading: '1.2 Percentiles, Tail Latency, and Fan-Out Amplification',
        lead: 'The slowest 1% of requests are not random noise—they determine whether your system feels fast or broken.',
        paragraphs: [
          'Suppose your API reports a mean response time of 30ms. That single number hides a bimodal reality: 98% of calls finish in 15ms, while 2% stall for 800ms due to a garbage collection pause, TCP packet retransmit, noisy-neighbor VM contention, or disk compaction. Those high percentiles (`p95`, `p99`, `p99.9`) are called tail latency.',
          'Why do engineers obsess over `p99`? First, users with the most data (your paying enterprise customers with huge histories) disproportionately hit the slowest code paths. Second, modern pages fan out across dozens of backend calls or shards in parallel. If a single call has a probability `p` of being slow, the probability that at least one of `N` independent parallel calls is slow is `1 - (1 - p)^N`.',
          'At `N = 50` and `p = 0.01` (a 99% healthy service!), `1 - 0.99^50 = 39.5%` of end-user page loads hit the slow tail. Worse, queueing at the frontend means a few slow requests can cause head-of-line blocking for fast requests queued right behind them.',
        ],
        callout: {
          kind: 'realworld',
          title: 'Google’s "The Tail at Scale" & Hedged Requests',
          body: 'In Jeff Dean & Luiz Barroso’s landmark paper, Google cut p99.9 read latency by over 90% on Bigtable by issuing a "hedged request": if a read hasn’t returned within the 95th-percentile threshold (e.g., 10ms), the client fires a duplicate read to another replica and takes whichever reply arrives first—costing only ~2–5% extra read traffic.',
        },
        checkpoint: {
          question: 'Why must you NEVER blindly enable Hedged Requests on a non-idempotent POST `/charge-card` endpoint?',
          answer:
            'Because both the primary request and the hedged backup request can succeed! Hedged requests are safe for read-only lookups or strictly idempotent operations with server-side deduplication keys.',
        },
      },
      {
        id: 'ch1-s3',
        heading: '1.3 Compute/Storage Disaggregation & Cloud Trade-Offs',
        lead: 'In the 2nd Edition era, cloud object storage (S3/GCS) fundamentally reshaped how scalable databases are built.',
        paragraphs: [
          'Classic distributed databases (like original Cassandra or HDFS) used a shared-nothing architecture: every node owned both CPU and local attached disks. Adding storage meant paying for idle CPU; replacing a dead node meant copying terabytes over the network to rebalance shards.',
          'Modern cloud-native systems (Snowflake, Neon Postgres, Aurora, WarpStream, Turbopuffer, Iceberg lakes) disaggregate stateless compute nodes from shared, multi-AZ durable object storage (S3/GCS). Object storage gives 11 nines of durability at ~$0.02/GB-month, while compute nodes cache hot working sets on local NVMe SSDs and scale up or down in seconds.',
          'The trade-off is first-byte latency (~15–60ms to S3 vs. 0.1ms to local NVMe) and per-API request pricing (`PUT`/`GET` costs). Smart architectures batch small writes into larger immutable segments (or use a low-latency WAL tier) before flushing to object storage.',
        ],
        codeBlock: {
          lang: 'text',
          title: 'Mental Rule of Thumb: Vertical vs. Shared-Nothing vs. Disaggregated',
          code: `Dataset < 4 TB & QPS < 20k  --> Single beefy Postgres + Read Replicas (simplest ops!)
Ultra-low latency (<2ms)    --> Local NVMe / In-Memory + Shared-Nothing (Redis, ScyllaDB)
Massive elastic data / OLAP --> Disaggregated Compute + S3/Parquet/Iceberg (ClickHouse, Snowflake)`,
        },
      },
      {
        id: 'ch1-s4',
        heading: '1.4 Data Systems Taxonomy: Operational vs. Analytical & Specialized Engines',
        lead: 'Knowing the five canonical building blocks of data-intensive systems keeps you from forcing one tool to do five conflicting jobs.',
        paragraphs: [
          'Nearly every large-scale software system combines five core primitives: **Databases** (durable primary state), **Caches** (speeding up expensive/repeated reads in RAM), **Search Indexes** (keyword, fuzzy, and vector retrieval), **Stream Processing / Message Brokers** (asynchronous event delivery between services), and **Batch Processing / Lakehouses** (periodically crunching huge historical datasets).',
          'A critical 2nd-Edition distinction is **Operational Systems (OLTP)**—user-facing, millisecond latency, touching a handful of records per request—versus **Analytical Systems (OLAP)**—internal analysts/ML pipelines scanning billions of rows over seconds or minutes. Mixing both on the same cluster inevitably causes analytical table scans to evict hot operational working sets from RAM.',
        ],
      },
      {
        id: 'ch1-s5',
        heading: '1.5 Multi-Tenancy, Noisy Neighbors & Cloud Cost Economics',
        lead: 'In cloud environments, shared infrastructure brings "noisy neighbor" tail spikes and subtle egress/API cost traps.',
        paragraphs: [
          'Running multiple customers (tenants) on shared databases and compute slashes infrastructure bills, but introduces the **Noisy Neighbor** problem: one tenant runs a giant export or suffers a traffic surge and degrades `p99` for everyone else. Production systems isolate tenants using **per-tenant rate limits**, **queue fairness**, **cell-based architectures**, or **Shuffle Sharding** (assigning each tenant a unique random subset of `k` workers out of `N` so two tenants rarely overlap completely).',
          'At scale, architecture choices are also **FinOps** choices: cross-AZ network transfer fees (`$0.01/GB` each way in AWS!) can exceed compute costs if chatty microservices bounce huge payloads across availability zones on every request. Zone-aware routing (keeping read traffic local to the same AZ unless unhealthy) often cuts cloud bills by 30–50% while lowering latency.',
        ],
        callout: {
          kind: 'realworld',
          title: 'AWS Shuffle Sharding for Multi-Tenant Isolation',
          body: 'With 8 backend workers and 2 workers per tenant, there are `C(8,2) = 28` distinct combinations—so a single bad tenant overloading its 2 assigned workers affects at most 1 of another tenant’s 2 workers, letting healthy retries succeed immediately.',
        },
      },
    ],
    tradeoffs: [
      {
        option: 'Scale Up (Vertical)',
        bestFor: 'Simpler ops, strict ACID transactions, datasets fitting on one beefy NVMe node',
        tradeoff: 'Hard hardware ceiling, single failure domain, expensive at extreme tiers',
        examples: 'Large PostgreSQL / RDS instances, single-node DuckDB',
      },
      {
        option: 'Scale Out (Shared-Nothing)',
        bestFor: 'Sub-millisecond tail latency at huge throughput, local NVMe speed',
        tradeoff: 'Expensive rebalancing when nodes join/leave; compute and storage coupled',
        examples: 'Cassandra, ScyllaDB, CockroachDB, Redis Cluster',
      },
      {
        option: 'Disaggregated (Compute + Object Storage)',
        bestFor: 'Elastic scaling, cheap petabyte durability, zero-copy branching/failover',
        tradeoff: 'Higher cold-read latency (S3 RTT ~20–60ms); needs local NVMe cache + batching',
        examples: 'Amazon Aurora, Neon, Snowflake, WarpStream, ClickHouse Cloud',
      },
    ],
    drills: [
      {
        id: 'ch1-d1',
        tag: 'Tail Latency Math',
        prompt:
          'Your homepage API aggregates 25 independent backend calls in parallel. Each individual service meets its SLA with a 99% probability of responding under 50ms (1% chance of >400ms). Roughly what percentage of homepage loads will take >400ms?',
        options: [
          '~1%, because all 25 calls run in parallel',
          '~5%, because averages smooth out occasional spikes',
          '~22%, because `1 - (0.99)^25 ≈ 0.222`',
          '~50%, because latency scales linearly with service count',
        ],
        correctIndex: 2,
        explanation:
          'For the homepage to finish fast, ALL 25 parallel calls must avoid the 1% slow tail: `0.99^25 ≈ 0.778`, so ~22.2% of page loads hit the slow tail.',
      },
      {
        id: 'ch1-d2',
        tag: 'Hedged Requests',
        prompt:
          'You add Hedged Requests to a read-only search service fanning out to 30 shards, firing a backup request if a shard hasn’t replied after 25ms (its p95). Why is waiting until p95 critical instead of firing two requests immediately at `t = 0`?',
        options: [
          'Firing at `t = 0` would double total cluster read QPS (100% overhead), whereas waiting until p95 adds only ~5% extra load while still eliminating almost all p99.9 stalls',
          'TCP does not allow two simultaneous requests from the same client',
          'Firing at `t = 0` increases p50 latency by 2x',
          'Waiting until p95 eliminates the need for idempotency',
        ],
        correctIndex: 0,
        explanation:
          'Delaying the hedge until the p95 threshold means 95% of requests finish on the first try with zero extra load, while the 5% slow tail gets rescued by a fast backup replica.',
      },
      {
        id: 'ch1-d3',
        tag: 'Cloud Architecture',
        prompt:
          'Your team wants to write 50,000 individual 500-byte events per second directly as separate `PUT` objects to Amazon S3 to keep the architecture "stateless and cheap." What breaks immediately?',
        options: [
          'S3 cannot store objects smaller than 1 MB',
          'S3 per-request `PUT` pricing ($0.005 / 1,000 PUTs) explodes to ~$650k/year AND each individual `PUT` adds ~20–50ms latency; you should batch into larger segments first',
          'S3 only allows 100 writes per second per bucket',
          'S3 deletes objects smaller than 4 KB automatically',
        ],
        correctIndex: 1,
        explanation:
          'Object storage is extraordinarily cheap per GB stored, but expensive per tiny API call. Batching events into multi-megabyte immutable chunks (via Kafka/WAL/buffer) reduces API costs by 1,000x+.',
      },
      {
        id: 'ch1-d4',
        tag: 'Multi-Tenancy & Isolation',
        prompt:
          'Your SaaS platform hosts 5,000 tenants on a shared 16-node worker pool. Occasionally one tenant triggers a burst of expensive jobs that causes a 15-minute outage for ALL 5,000 tenants. Which architectural pattern dramatically reduces blast radius without giving every tenant dedicated servers?',
        options: [
          'Put all 5,000 tenants onto 1 giant vertical server',
          'Shuffle Sharding (assigning each tenant a unique subset of e.g. 2 of 16 workers) combined with per-tenant rate limits',
          'Disable retries across all tenants',
          'Switch all database columns from `VARCHAR` to `TEXT`',
        ],
        correctIndex: 1,
        explanation:
          'With 16 workers and 2 workers per tenant, there are `C(16,2) = 120` unique subsets—limiting any single noisy neighbor’s blast radius to a tiny fraction of tenants while keeping shared utilization high.',
      },
      {
        id: 'ch1-d5',
        tag: 'Cloud Networking Costs',
        prompt:
          'After deploying a 12-service Kubernetes architecture spread across 3 AWS Availability Zones, your monthly cloud bill shows $45,000/month in unexpected inter-AZ data transfer fees. What is the cleanest architectural fix?',
        options: [
          'Move all 12 services into a single AZ and give up high availability',
          'Enable topology/zone-aware routing (e.g., Envoy locality-weighted load balancing) so read/RPC traffic stays within the same AZ by default and only fails over cross-AZ when local pods are unhealthy',
          'Replace HTTP/2 with HTTP/1.0',
          'Increase container memory limits',
        ],
        correctIndex: 1,
        explanation:
          'Zone-aware routing preserves multi-AZ fault tolerance while eliminating ~95% of unnecessary cross-AZ hops—cutting both network transfer bills and tail latency.',
      },
    ],
  },
  {
    id: 2,
    part: 'Part I: Foundations',
    title: 'Defining Nonfunctional Requirements',
    ed1Ref: '1st Ed: Ch. 1 (Reliability / Scalability / Maintainability)',
    readTime: '24 min',
    priority: 'Core for Scale',
    tagline:
      'Scalability is meaningless without naming your load parameter—and reliability at scale requires designing against queueing collapse and retry storms.',
    keywords: ['reliability', 'scalability', 'maintainability', 'load shedding', 'retry storm', 'backpressure', 'fan-out', 'SLO'],
    objectives: [
      'Quantify workload using explicit load parameters (QPS, read/write ratio, fan-out skew) before picking an architecture.',
      'Understand the Twitter/X home-timeline Push vs. Pull vs. Hybrid trade-off as a canonical scaling case study.',
      'Prevent metastable retry storms using timeouts, exponential backoff with jitter, retry budgets, and edge load shedding.',
    ],
    mentalModel: [
      'Never say "this system is scalable" in a design doc without specifying the load parameter (e.g., peak writes/sec, celebrity follower fan-out, active WebSocket connections, or cache hit rate).',
      'Faults (disk dying, AZ blip, slow dependency) are normal; failures (user-facing outage) occur when faults cascade uncontained.',
      'Queueing theory kicks in ruthlessly past ~75–80% utilization: latency rises non-linearly, timeouts fire, and naive retries multiply offered load into metastable collapse.',
    ],
    scaleTrap:
      'A brief 5-second DB hiccup causes 200 app servers to retry failed requests immediately 3x—tripling incoming QPS so the DB stays permanently pinned at 100% CPU even after the original blip ends.',
    simAfterSectionIndex: 1,
    simTitle: 'Saturation, Retry Storm & Load Shedding Simulator',
    simSubtitle:
      'Watch a 3-tick +38% traffic spike hit your cluster under No Retries, Blind 3x Retries (metastable collapse!), and Jitter + Load Shedding.',
    labExperiments: [
      'Keep Baseline QPS at 18,000 and Capacity at 20,000 under "Blind 3x Retries". Notice that even AFTER the burst ends at T6, T6–T10 stay stuck in red collapse!',
      'Switch to "Jitter + Load Shedding" at the exact same QPS. Watch the edge shed excess traffic (amber bars) so goodput stays high and latency stays healthy.',
      'Increase Payload to 16 KB and check the live Back-of-the-Envelope Network MB/s and Daily Write Storage GB/day counters.',
    ],
    sections: [
      {
        id: 'ch2-s1',
        heading: '2.1 Describing Load: The Fan-Out Case Study',
        lead: 'Two systems with the same average QPS can need completely different architectures depending on their skew.',
        paragraphs: [
          'DDIA’s classic illustration is a social home timeline (like X/Twitter). Suppose there are ~5,000 new posts/sec on average (12k peak) and ~300,000 timeline reads/sec. The bottleneck is NOT raw write volume—it is fan-out: each user follows many people, and some celebrities have 50 million followers.',
          'Approach 1 (Pull / Fan-out on Read): insert each post into a global `posts` table. When a user opens the app, query all followed accounts and merge-sort their recent posts. Writes are cheap (`O(1)`), but 300k reads/sec each running a multi-user join crushes the database.',
          'Approach 2 (Push / Fan-out on Write): maintain a precomputed Redis timeline list per user. When Alice posts, push the post ID into every follower’s cache. Reads become instant `O(1)` lookups—until a celebrity with 50M followers posts and triggers 50 million cache writes!',
          'The real massive-scale solution is Hybrid: fan-out on write for normal users (<10k followers), and merge celebrity posts on read at query time. Naming the load parameter (distribution of followers per user) immediately revealed the real bottleneck.',
        ],
        diagram: {
          title: 'Hybrid Timeline Architecture (Push + Pull)',
          caption: 'Click components or step through how normal posts vs. celebrity posts take different paths.',
          height: 230,
          nodes: [
            {
              id: 'normal',
              label: 'Normal Post',
              sublabel: '200 followers',
              x: 16,
              y: 26,
              w: 142,
              h: 58,
              tone: 'emerald',
              detail: '99.9% of accounts have modest follower counts, making async push into follower caches cheap and fast.',
              failureMode: 'Queue backlog if fan-out workers under-scale during major live events (World Cup, elections).',
            },
            {
              id: 'celeb',
              label: 'Celebrity Post',
              sublabel: '50M followers',
              x: 16,
              y: 138,
              w: 142,
              h: 58,
              tone: 'coral',
              detail: 'High-follower accounts bypass fan-out-on-write and only write once to their own outbox cache.',
              failureMode: 'Without hybrid routing, one celebrity tweet triggers 50M writes and stalls every other user’s delivery by minutes.',
            },
            {
              id: 'fanout',
              label: 'Fan-Out Workers',
              sublabel: 'Async Push Pool',
              x: 224,
              y: 26,
              w: 148,
              h: 58,
              tone: 'accent',
              detail: 'Reads follower graph and pushes post ID into each active follower’s precomputed Redis timeline.',
            },
            {
              id: 'inbox',
              label: 'User Timeline Cache',
              sublabel: 'Redis List / ZSET',
              x: 452,
              y: 26,
              w: 158,
              h: 58,
              tone: 'emerald',
              detail: 'Pre-materialized list of recent post IDs for instant O(1) timeline reads.',
            },
            {
              id: 'outbox',
              label: 'Celebrity Outbox',
              sublabel: 'Single Write Store',
              x: 452,
              y: 138,
              w: 158,
              h: 58,
              tone: 'amber',
              detail: 'Stores only the celebrity’s own posts—merged at read time with the viewer’s precomputed inbox.',
            },
            {
              id: 'merger',
              label: 'Timeline Read API',
              sublabel: 'Merge & Rank',
              x: 716,
              y: 82,
              w: 148,
              h: 58,
              tone: 'violet',
              detail: 'Fetches precomputed inbox + small list of followed celebrities, merges by timestamp/rank in RAM.',
            },
          ],
          edges: [
            { from: 'normal', to: 'fanout', label: 'Async', tone: 'emerald' },
            { from: 'fanout', to: 'inbox', label: 'Push IDs', tone: 'accent' },
            { from: 'celeb', to: 'outbox', label: '1 write', tone: 'amber' },
            { from: 'inbox', to: 'merger', label: 'O(1) read' },
            { from: 'outbox', to: 'merger', label: 'Pull celeb', dashed: true, tone: 'amber' },
          ],
          walkthroughSteps: [
            {
              title: 'Normal User Path (Push)',
              activeNodeIds: ['normal', 'fanout', 'inbox'],
              explanation: 'A normal user posts → `Fan-Out Workers` push the post ID into ~200 followers’ Redis timelines asynchronously.',
            },
            {
              title: 'Celebrity Path (Pull)',
              activeNodeIds: ['celeb', 'outbox'],
              explanation: 'A celebrity with 50M followers writes ONCE to `Celebrity Outbox`, avoiding 50 million cache mutations.',
            },
            {
              title: 'Fast Hybrid Read',
              activeNodeIds: ['inbox', 'outbox', 'merger'],
              explanation: 'When a viewer loads home, `Timeline Read API` reads their precomputed inbox AND pulls recent posts from the handful of celebrities they follow, merging in memory.',
            },
          ],
        },
      },
      {
        id: 'ch2-s2',
        heading: '2.2 Queueing Collapse, Retry Storms & Load Shedding',
        lead: 'Near 100% utilization, latency does not grow linearly—it shoots vertical into a cliff.',
        paragraphs: [
          'From queueing theory (Little’s Law: `L = λ × W`, and M/M/1 delay proportional to `1 / (1 - ρ)` where `ρ` is utilization), going from 50% CPU to 75% CPU roughly doubles queueing wait; going from 90% to 99% multiplies wait by 10x. Worse, once requests sit in queues longer than the client timeout, your servers waste CPU computing responses for clients that already hung up!',
          'When clients retry those timed-out requests immediately without backoff, offered load jumps from 105% of capacity to 300%. Even after the original traffic spike ends, the retry queue sustains itself indefinitely—a metastable failure.',
          'Production massive-scale systems enforce four defenses together: (1) strict end-to-end deadlines propagated across RPCs so backends drop already-expired work; (2) exponential backoff with full jitter (`rand(0, min(cap, base * 2^attempt))`) to break synchronized thundering herds; (3) client-side retry budgets (never retry more than ~10% of total traffic); and (4) edge load shedding (returning fast HTTP 503 for low-priority traffic before queues fill).',
        ],
        codeBlock: {
          lang: 'ts',
          title: 'AWS Builders’ Library Pattern: Full-Jitter Exponential Backoff + Retry Budget',
          code: `async function callWithBackoff<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  const baseMs = 50, capMs = 2000;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt === maxAttempts - 1 || !isRetryable(err)) throw err;
      // Full jitter spreads retries uniformly to prevent synchronized waves
      const maxDelay = Math.min(capMs, baseMs * 2 ** attempt);
      const sleepMs = Math.random() * maxDelay;
      await new Promise((r) => setTimeout(r, sleepMs));
    }
  }
  throw new Error('unreachable');
}`,
        },
        checkpoint: {
          question: 'Why does adding random "jitter" to exponential backoff matter so much after a brief outage?',
          answer:
            'Without jitter, 10,000 clients that failed at `t = 0` all wake up at `t = 1s`, `t = 2s`, and `t = 4s` in synchronized waves—hammering the recovering service right back down.',
        },
      },
      {
        id: 'ch2-s3',
        heading: '2.3 Operability, Evolvability & Back-of-the-Envelope Math',
        lead: 'Most of the lifetime cost of a massive system isn’t initial coding—it is on-call toil, migrations, and change velocity.',
        paragraphs: [
          'DDIA defines maintainability through three concrete lenses: Operability (making it easy for teams to keep the system healthy with metrics, tracing, and safe rollbacks), Simplicity (removing accidental complexity via clean abstractions), and Evolvability (making future architectural changes cheap).',
          'Before writing code for any large-scale project, always write a 5-line back-of-the-envelope budget in your design doc: Peak QPS (typically 3–5× average), network bandwidth (`QPS × payload size`), daily storage growth (`writes/sec × 86,400 × record size × replication factor`), and hot working-set RAM size. That 2-minute calculation instantly eliminates dead-end architectures.',
        ],
        callout: {
          kind: 'insight',
          title: 'The 100,000 Seconds Rule for Mental Math',
          body: 'A day has `86,400` seconds (≈ `10^5`). So `100M requests/day ≈ 1,150 QPS` average (`~3,500–5,000 QPS` peak). `10,000 writes/sec × 1 KB` is `10 MB/s` or `~860 GB/day` (`~2.6 TB/day` with 3× replication).',
        },
      },
      {
        id: 'ch2-s4',
        heading: '2.4 Hardware, Software & Human Faults (Chaos Engineering)',
        lead: 'Hardware failures are uncorrelated; software bugs and bad operator configs take down all replicas simultaneously.',
        paragraphs: [
          'DDIA divides faults into three distinct classes with very different blast radii: **Hardware Faults** (disks with ~10–50 year MTTF fail daily in a 10,000-disk cluster, RAM bit flips, power cuts) are mostly independent and handled by hardware/software redundancy. **Systematic Software Errors** (a leap-second kernel bug, a bad input crashing every parser node simultaneously, a runaway memory leak) are far nastier because they correlate across ALL nodes at once!',
          'The #1 cause of major production outages, however, is **Human Error** (misconfigured DNS/firewall/feature flags, bad DB migrations). Reliable systems don’t blame engineers—they make mistakes hard to cause and instant to reverse: staging sandboxes with realistic data, gradual canary rollouts (1% → 10% → 100%), automated rollback triggers, and **Chaos Engineering** (deliberately injecting node kills and latency faults like Netflix Chaos Monkey so resilience is continuously tested, not hoped for).',
        ],
      },
      {
        id: 'ch2-s5',
        heading: '2.5 Measuring Reliability: SLIs, SLOs, Error Budgets & Percentile Math',
        lead: 'You cannot average percentiles—and chasing 100% uptime stalls engineering velocity.',
        paragraphs: [
          'Three terms anchor production reliability: an **SLI (Service Level Indicator)** is the measured metric (e.g., % of requests returning `< 200ms` and non-5xx), an **SLO (Service Level Objective)** is your internal target (e.g., `99.9%` over 30 days = `43.2 minutes` of allowed downtime/error budget), and an **SLA** is the legal contract with customer refund penalties (always looser than your internal SLO).',
          'A classic monitoring bug: **never average `p99` values across servers!** If Server A handles 10,000 req/s with `p99 = 40ms` and Server B handles 100 req/s with `p99 = 800ms`, averaging them yields `420ms`—completely wrong! Always aggregate latency using mergeable **histograms** (Prometheus native histograms, HDR Histogram, or DDSketch) across nodes before computing fleet-wide `p99`.',
        ],
        checkpoint: {
          question: 'Why does Google SRE treat 100% availability as the WRONG target for almost every system?',
          answer:
            'Every extra "nine" (99.9% → 99.99% → 99.999%) increases engineering/hardware cost exponentially and leaves zero **error budget** to ship features, deploy migrations, or run experiments. Users on flaky mobile networks can’t even perceive 99.999% vs 99.95%!',
        },
      },
    ],
    tradeoffs: [
      {
        option: 'Pull (Fan-out on Read)',
        bestFor: 'Celebrity / high-follower accounts where writing to millions of timelines is too slow',
        tradeoff: 'Higher read latency and compute on every timeline fetch',
        examples: 'Hybrid X/Twitter timeline for celebrity accounts',
      },
      {
        option: 'Push (Fan-out on Write)',
        bestFor: 'Normal users (<10k followers) to make reads O(1) cache lookups',
        tradeoff: 'High write amplification when a user has millions of followers',
        examples: 'Precomputed Redis home-timeline caches',
      },
      {
        option: 'Load Shedding (Fast 503)',
        bestFor: 'Protecting core latency SLAs during unexpected traffic spikes',
        tradeoff: 'Rejects excess low-priority requests early rather than timing out everyone',
        examples: 'Envoy overload manager, AWS API Gateway throttling',
      },
    ],
    drills: [
      {
        id: 'ch2-d1',
        tag: 'Metastable Failure',
        prompt:
          'Your write-heavy ingestion cluster is running at 92% CPU utilization. A sudden 20% traffic burst hits, p99 latency spikes from 40ms to 6 seconds, and clients start timing out at 2 seconds and immediately retrying 3 times. What is the single highest-leverage immediate mitigation?',
        options: [
          'Increase client timeouts from 2s to 30s so fewer requests time out',
          'Enable load shedding / admission control at the edge and add exponential backoff + jitter (plus retry budgets) on clients',
          'Switch from JSON to Protobuf to shave 2ms off serialization',
          'Add more retry attempts so transient failures eventually succeed',
        ],
        correctIndex: 1,
        explanation:
          'Raising timeouts or adding retries makes queue buildup and metastable collapse worse. Load shedding protects healthy throughput while retry budgets + jitter stop load amplification.',
      },
      {
        id: 'ch2-d2',
        tag: 'Capacity Math',
        prompt:
          'You design an IoT telemetry pipeline ingesting 25,000 events/sec, each 2 KB uncompressed, stored with 3× replication (no compression yet). Roughly how much raw disk capacity do you consume per DAY?',
        options: [
          '~50 GB/day',
          '~430 GB/day',
          '~4.3 TB/day (1×) → ~13 TB/day with 3× replication',
          '~130 TB/day',
        ],
        correctIndex: 2,
        explanation:
          '`25,000 × 2 KB = 50 MB/s`. Multiply by `86,400 s/day ≈ 4.32 TB/day` raw; with `3×` replication that is `~13 TB/day` (which immediately tells you compression + tiered cold S3 storage is mandatory!).',
      },
      {
        id: 'ch2-d3',
        tag: 'Deadline Propagation',
        prompt:
          'A user’s mobile app times out after 3 seconds, yet your backend service A spends 2.8 seconds waiting on DB, then calls Service B which runs a 5-second query anyway. What pattern prevents backends from burning CPU on dead requests?',
        options: [
          'Propagating the remaining request deadline (gRPC deadline / context timeout) across every downstream hop and cancelling expired work',
          'Increasing thread-pool size on Service B to 10,000 threads',
          'Disabling HTTP keep-alive connections',
          'Caching 500 Internal Server Error responses',
        ],
        correctIndex: 0,
        explanation:
          'Deadline propagation lets Service B immediately see only 0.2s remain (or 0s remain) and cancel the query before wasting DB locks and CPU on a caller that already gave up.',
      },
      {
        id: 'ch2-d4',
        tag: 'Observability Math',
        prompt:
          'Your 20 API pods each compute their own local `p99` latency every minute, and your dashboard displays `AVG(pod_p99)` as the "Fleet p99 Latency." Why is this dashboard mathematically broken?',
        options: [
          'Percentiles are non-linear and cannot be averaged across uneven sample counts; you must aggregate raw histogram buckets (e.g., Prometheus `histogram_quantile` or HDR Histogram/DDSketch) before computing fleet p99',
          '`p99` can only be computed once per 24 hours',
          'Averaging p99 always underestimates latency by exactly 50%',
          'Dashboards should always display mean latency instead of p99',
        ],
        correctIndex: 0,
        explanation:
          'A single low-traffic canary pod or a few slow outliers completely skew `AVG(p99)`. Mergeable histograms (`histogram_quantile` / DDSketch) combine distributions accurately across fleets.',
      },
      {
        id: 'ch2-d5',
        tag: 'Correlated Faults',
        prompt:
          'You deploy your API across 3 Availability Zones with redundant hardware, yet a malformed regex inside a user-uploaded JSON header crashes ALL 60 pods across all 3 AZs within 10 seconds. Which fault category is this, and what protects against it?',
        options: [
          'Hardware fault; buy RAID-10 disks',
          'Correlated systematic software bug ("poison pill"); mitigate via strict input validation/size bounds, canary rollouts, fast rollback, and isolation/circuit-breaking of toxic inputs',
          'Normal network partition; switch to UDP',
          'Disk compaction stall; enable Bloom filters',
        ],
        correctIndex: 1,
        explanation:
          'Redundant replicas don’t stop correlated bugs that crash every identical binary on the same input. Defend with defensive input validation, memory/CPU sandboxing, and canary deployments.',
      },
    ],
  },
  {
    id: 3,
    part: 'Part I: Foundations',
    title: 'Data Models and Query Languages',
    ed1Ref: '1st Ed: Ch. 2',
    readTime: '23 min',
    priority: 'Essential',
    tagline:
      'Your data model dictates storage locality, join cost, and write fan-out—choose based on whether your domain is tree-structured, tabular/relational, or deeply networked.',
    keywords: ['relational', 'document', 'graph', 'SQL', 'NoSQL', 'schema-on-read', 'locality', 'joins', 'Cypher'],
    objectives: [
      'Recognize when document storage locality beats relational normalization—and when many-to-many links flip the answer.',
      'Distinguish schema-on-write (enforced on insert) from schema-on-read (interpreted by app code at query time).',
      'Identify workloads where Graph / ReBAC models eliminate painful recursive SQL joins.',
    ],
    mentalModel: [
      'Document databases optimize for self-contained 1:many aggregates (trees) via storage locality: one disk seek loads the entire entity without joining 5 tables.',
      'Relational databases dominate when entities have rich many-to-one / many-to-many links, shared references, and unpredictable ad-hoc query patterns.',
      'Graph databases excel when edges are first-class and queries traverse arbitrary-length paths (fraud rings, Google Zanzibar permissions, supply chains, recommendations).',
    ],
    scaleTrap:
      'Embedding a shared entity (like `Company` or `Product`) inside 50M user/order documents gives fast reads on Day 1—until a global update forces a massive non-atomic fan-out rewrite across millions of documents.',
    simAfterSectionIndex: 1,
    simTitle: 'Relational vs. Document vs. Graph Access-Pattern Explorer',
    simSubtitle:
      'Switch between Relational, Document, and Graph models across three real workloads to compare disk seeks, write fan-out, and query shapes.',
    labExperiments: [
      'Compare "Fetch Profile" under Relational (multi-table join) vs. Document (1 contiguous disk seek).',
      'Now click "Rename Org Globally" under Document vs. Relational—observe how denormalization flips a 1-row atomic UPDATE into 100k+ document rewrites!',
      'Click "3-Hop Fraud Ring" across all three models to see why variable-length traversals belong in graph engines (or specialized index structures).',
    ],
    sections: [
      {
        id: 'ch3-s1',
        heading: '3.1 Storage Locality vs. Normalization',
        lead: 'Normalization eliminates duplicate data; denormalization buys read locality by paying in write complexity.',
        paragraphs: [
          'Every data model is really a bet about which operations will dominate your workload. If you model a LinkedIn-style resume in SQL, one user profile splits across `users`, `positions`, `education`, and `contact_info`. Reading one profile requires either a 4-way join or multiple round-trip queries. In a Document database (MongoDB, DynamoDB, Firestore), that entire JSON tree sits contiguously on disk—one single read retrieves everything.',
          'The flip side appears the moment two documents need to reference the same shared concept (a `company_id`, `region_id`, or `skill_id`). Storing the company name as raw duplicated text inside every user document causes write fan-out and inconsistency whenever a company rebrands. As soon as your app grows many-to-one or many-to-many references, document databases force you to emulate joins in application code—losing the very locality you wanted.',
          'In practice, the boundary has blurred: PostgreSQL supports indexed `JSONB` columns for semi-structured sub-objects inside relational tables, while MongoDB added `$lookup` joins. The real architectural skill is knowing which data is a private aggregate (embed it) vs. a shared entity (normalize and reference by ID).',
        ],
        callout: {
          kind: 'insight',
          title: 'Schema-on-Write vs. Schema-on-Read',
          body: 'Document stores are often called "schemaless," which is misleading—they are **schema-on-read** (your application code still assumes a schema when parsing fields). Relational databases are **schema-on-write** (enforced by the DB). Schema-on-read shines when items are heterogeneous (e.g., third-party webhook payloads); schema-on-write shines when every row shares a stable structure and bad writes must fail loudly.',
        },
      },
      {
        id: 'ch3-s2',
        heading: '3.2 Many-to-Many & Graph Data Models',
        lead: 'When relationships between entities matter as much as the entities themselves, joins turn recursive.',
        paragraphs: [
          'Relational databases handle simple many-to-many relationships easily via join tables (`user_follows_user`). But when queries ask variable-depth questions—"is User A connected within 4 hops to a flagged fraud device?" or "does User X have view access to Document Y through nested groups and folders?"—SQL requires recursive Common Table Expressions (`WITH RECURSIVE`) that quickly become hard to read and tune.',
          'Property graph engines (Neo4j, Neptune) and specialized authorization graphs (Google Zanzibar / SpiceDB) treat vertices and typed directed edges as first-class primitives, storing adjacency pointers directly so traversing an edge is an `O(1)` hop rather than an `O(log N)` global index lookup.',
          'Graph databases come with a major scale trade-off, though: graphs are notoriously difficult to shard across machines without edges crossing network boundaries (the minimum-cut problem). At massive scale, systems like Meta’s TAO cache adjacency lists in front of sharded MySQL.',
        ],
        diagram: {
          title: 'How the Same Domain Maps Across 3 Models',
          caption: 'Click any storage model to inspect its sweet spot and scaling failure mode.',
          height: 220,
          nodes: [
            {
              id: 'rel',
              label: 'Relational (Tables)',
              sublabel: 'users ⋈ orgs',
              x: 20,
              y: 34,
              w: 206,
              h: 74,
              tone: 'accent',
              detail: 'Normalized rows linked by foreign keys. Optimizer chooses join plans automatically; single-row updates stay atomic.',
              failureMode: 'Deep recursive joins or wide multi-table joins across sharded databases become slow and complex.',
            },
            {
              id: 'doc',
              label: 'Document (JSON Tree)',
              sublabel: 'user_doc { embedded }',
              x: 337,
              y: 34,
              w: 206,
              h: 74,
              tone: 'emerald',
              detail: 'Self-contained aggregate stored contiguously on disk. Unbeatable 1-seek reads when fetched/written as a whole unit.',
              failureMode: 'Updating shared embedded entities triggers huge multi-document fan-out writes and partial drift.',
            },
            {
              id: 'gph',
              label: 'Graph (Nodes & Edges)',
              sublabel: '(u)-[:SHARES*1..3]-(f)',
              x: 654,
              y: 34,
              w: 206,
              h: 74,
              tone: 'violet',
              detail: 'Edges are first-class pointers (index-free adjacency). Expressive variable-depth traversals for fraud, permissions, and social graphs.',
              failureMode: 'Super-nodes (celebrities with millions of edges) and cross-machine sharding hops degrade tail latency.',
            },
          ],
          edges: [
            { from: 'rel', to: 'doc', label: 'Embed 1:N', dashed: true },
            { from: 'rel', to: 'gph', label: 'Many:Many hops', dashed: true, arcY: 222 },
          ],
        },
        checkpoint: {
          question: 'You have an e-commerce `orders` record containing line items and shipping address at purchase time. Should you embed or normalize the shipping address & item prices?',
          answer:
            'Embed (denormalize) them! An order is an immutable historical snapshot—if the customer moves or a product price changes next month, past orders MUST keep the address and price from when the purchase occurred.',
        },
      },
      {
        id: 'ch3-s3',
        heading: '3.3 Declarative vs. Imperative Query Languages',
        lead: 'Declarative languages (SQL, Cypher, CSS) hide execution details so the query optimizer can parallelize and use new indexes automatically.',
        paragraphs: [
          'Imperative code specifies HOW to compute a result step-by-step (loop over array, filter, sort). Declarative languages like SQL specify WHAT data you want, leaving the database engine free to choose an index scan, hash join, or parallel vectorized execution.',
          'This decoupling matters hugely at scale: when your dataset grows 100×, you can add a composite index or upgrade the database optimizer and speed up queries without rewriting application business logic.',
        ],
      },
      {
        id: 'ch3-s4',
        heading: '3.4 History Repeats: Hierarchical, Network, Relational & Document Convergence',
        lead: 'Document databases did not invent nested trees—1970s IMS hierarchical databases tried them first, and ran into the exact same many-to-many wall.',
        paragraphs: [
          'In the 1970s, IBM’s IMS stored data as nested hierarchical trees (strikingly similar to today’s JSON document databases!). When apps needed many-to-many relationships, two rivals emerged: the **Network Model (CODASYL)** (manual pointer-chasing access paths—fast, but brittle whenever schemas changed) and Edgar Codd’s **Relational Model** (simple tables + declarative SQL + automatic query optimizer).',
          'Relational won for 30+ years because the query optimizer only had to be written *once* instead of every developer hand-coding join paths. Today, Relational and Document databases are **converging**: PostgreSQL offers indexed `JSONB` for nested aggregates alongside full SQL joins, while MongoDB added multi-document transactions and `$lookup` joins.',
        ],
      },
      {
        id: 'ch3-s5',
        heading: '3.5 Triple-Stores, SPARQL, Datalog & MapReduce Querying',
        lead: 'Beyond Property Graphs (Cypher), knowledge graphs and rule engines express data as simple 3-part facts.',
        paragraphs: [
          'A **Triple-Store** (RDF / Semantic Web) stores EVERYTHING as `(subject, predicate, object)` triples—e.g., `(Lucy, born_in, Idaho)` and `(Idaho, within, USA)`. **SPARQL** queries these triples declaratively with clean variable pattern matching (`?person :born_in/:within+ :USA`).',
          '**Datalog** (powering Datomic, Google Zanzibar policy compilers, and static analysis engines) goes even further by letting you define reusable recursive inference *rules* (`within_recursive(X, Z) :- within(X, Y), within_recursive(Y, Z)`), building complex multi-hop deductions out of tiny composable logical rules. Meanwhile, **MapReduce querying** (used in CouchDB/early MongoDB) sits halfway between declarative and imperative: you supply pure `map` and `reduce` functions that the database runs in parallel across shards.',
        ],
        codeBlock: {
          lang: 'prolog',
          title: 'Datalog Recursive Inference Rule (Composable Multi-Hop Reasoning)',
          code: `% Base facts (triples):
within(idaho, usa).
within(usa, north_america).
born_in(lucy, idaho).

% Reusable recursive rule:
within_recursive(Loc, Parent) :- within(Loc, Parent).
within_recursive(Loc, Ancestor) :- within(Loc, Mid), within_recursive(Mid, Ancestor).

% Query: everyone born anywhere inside North America!
?- born_in(Person, Loc), within_recursive(Loc, north_america).`,
        },
      },
    ],
    tradeoffs: [
      {
        option: 'Relational (Normalized)',
        bestFor: 'Many-to-many relations, strong integrity, evolving ad-hoc queries',
        tradeoff: 'Data split across tables can require multi-index joins under heavy read load',
        examples: 'PostgreSQL, MySQL, CockroachDB, Spanner',
      },
      {
        option: 'Document (Aggregate-Oriented)',
        bestFor: 'Self-contained entities fetched/written as a unit, immutable snapshots, flexible schemas',
        tradeoff: 'Weak cross-document joins; denormalized updates require background fan-out',
        examples: 'MongoDB, DynamoDB, Couchbase, Firestore',
      },
      {
        option: 'Graph (Property / ReBAC)',
        bestFor: 'Variable-depth multi-hop traversals, access control (Zanzibar), fraud detection',
        tradeoff: 'Harder to partition across machines without cross-shard edge hops',
        examples: 'Neo4j, Amazon Neptune, SpiceDB',
      },
    ],
    drills: [
      {
        id: 'ch3-d1',
        tag: 'Denormalization Trade-Off',
        prompt:
          'You store user profiles in a document store with embedded company objects (`{ companyName, logoUrl }`) inside each of 50 million user documents. Product asks for instant company rebranding so updating a company name reflects across all employees immediately. Why is this painful?',
        options: [
          'Document stores cannot index string fields',
          'A single company rename becomes a massive multi-document fan-out write with partial-failure risk instead of updating one normalized row',
          'Document stores forbid nested JSON objects deeper than 2 levels',
          'Document stores only support eventual reads on primary keys',
        ],
        correctIndex: 1,
        explanation:
          'Denormalization trades fast single-seek reads for expensive fan-out writes. Updating a shared entity embedded across millions of documents cannot be done atomically in one row update.',
      },
      {
        id: 'ch3-d2',
        tag: 'When Embedding Wins',
        prompt:
          'For which of these features is embedding sub-records inside a Document (or Postgres `JSONB`) the CLEANEST architectural choice?',
        options: [
          'Shared company metadata referenced by 200,000 employee profiles',
          'An immutable invoice/receipt capturing line items, tax rate, and billing address at the exact moment of checkout',
          'A real-time corporate permission hierarchy with nested groups and document inheritance',
          'A multi-user banking ledger tracking account transfers',
        ],
        correctIndex: 1,
        explanation:
          'An invoice is a self-contained, immutable point-in-time aggregate fetched as one unit—embedding guarantees storage locality AND ensures future price/address changes never mutate historical receipts.',
      },
      {
        id: 'ch3-d3',
        tag: 'Graph Scaling',
        prompt:
          'Your permissions system checks whether User U can view Document D across arbitrarily nested Teams → Folders → Subfolders → Documents (up to 8 levels deep). Why do Google Zanzibar / SpiceDB model this as a graph rather than normalized SQL joins on every API request?',
        options: [
          'SQL cannot store parent-child relationships',
          'Variable-depth multi-hop traversals become expensive recursive SQL joins at high QPS, whereas specialized graph/ReBAC engines optimize adjacency traversal and subtree caching',
          'Graph databases automatically provide strong ACID serializability across regions with zero latency',
          'JSON cannot represent nested folders',
        ],
        correctIndex: 1,
        explanation:
          'Recursive SQL joins scale poorly on deep authorization graphs at hundreds of thousands of QPS. Graph/ReBAC systems index adjacency edges directly and cache intermediate check results.',
      },
      {
        id: 'ch3-d4',
        tag: 'Declarative vs. Imperative',
        prompt:
          'Why did the Relational Model (SQL) beat the 1970s CODASYL Network Model even though CODASYL let programmers follow low-level record pointers directly?',
        options: [
          'CODASYL could not store integers',
          'SQL’s declarative queries decoupled application code from physical access paths—letting the query optimizer automatically exploit new indexes and parallel execution without rewriting app code',
          'Relational databases never use pointers internally',
          'SQL forbids joins across more than 2 tables',
        ],
        correctIndex: 1,
        explanation:
          'Hardcoding physical pointer traversal (CODASYL) made every schema or access-pattern change a massive rewrite. Declarative SQL delegates execution planning to the optimizer.',
      },
      {
        id: 'ch3-d5',
        tag: 'Hybrid SQL + JSONB',
        prompt:
          'Your SaaS billing platform needs strict relational foreign keys across `orgs`, `invoices`, and `payments`, PLUS each tenant stores 30 arbitrary custom metadata fields per invoice. What is the cleanest data model?',
        options: [
          'Create 300 nullable columns (`custom_1`..`custom_300`) in SQL',
          'Store core normalized relational entities in PostgreSQL AND put heterogeneous per-tenant metadata inside an indexed `JSONB` column (combining schema-on-write core + schema-on-read extension)',
          'Move your entire financial ledger into an unindexed CSV file',
          'Deploy three separate graph databases',
        ],
        correctIndex: 1,
        explanation:
          'Modern Relational + Document convergence (`JSONB` with GIN indexes in Postgres) gives you normalized ACID integrity for core relationships AND flexible aggregate locality for custom metadata.',
      },
    ],
  },
  {
    id: 4,
    part: 'Part I: Foundations',
    title: 'Storage and Retrieval',
    ed1Ref: '1st Ed: Ch. 3',
    readTime: '32 min',
    priority: 'Core for Scale',
    tagline:
      'Every storage engine balances the RUM triad (Read, Update/Write, Memory/Space amplification)—understanding LSM-Trees, B-Trees, and Columnar layouts lets you pick and tune databases from first principles.',
    keywords: ['LSM', 'B-Tree', 'SSTable', 'MemTable', 'WAL', 'compaction', 'Bloom filter', 'OLTP', 'OLAP', 'columnar', 'Parquet'],
    objectives: [
      'Trace exact read and write paths inside an LSM-Tree (WAL → MemTable → Immutable SSTables + Compaction + Bloom Filters).',
      'Trace exact read and write paths inside a B-Tree (WAL + fixed-size 4–16KB in-place pages + page splits).',
      'Explain why OLAP analytics databases use column-oriented storage and compression instead of row-oriented OLTP storage.',
    ],
    mentalModel: [
      'LSM-Trees (RocksDB, Cassandra, ScyllaDB, Pebble) convert random writes into fast sequential appends—giving huge write throughput and compact storage, at the cost of background compaction I/O spikes and multi-level reads.',
      'B-Trees (PostgreSQL, MySQL InnoDB, SQLite) update fixed-size 4–16KB pages in place (with WAL for crash safety): predictable point/range read latency and clean row-level locking, at the cost of higher write amplification.',
      'OLTP (row-oriented: fetch all 20 columns of 1 user fast) vs. OLAP (column-oriented Parquet/ClickHouse/BigQuery: scan 2 columns across 100M rows with SIMD + RLE compression).',
    ],
    scaleTrap:
      'Running sustained heavy writes on an LSM-Tree without tuning compaction bandwidth triggers "compaction stalls" where L0 SSTables pile up and p99 write latency spikes 50x while compaction saturates disk IOPS.',
    simAfterSectionIndex: 1,
    simTitle: 'Interactive LSM-Tree vs. B-Tree Storage Engine',
    simSubtitle:
      'Write, update, burst, compact, and lookup keys side-by-side to compare sequential LSM appends & Bloom filters against in-place B-Tree pages.',
    labExperiments: [
      'Click "Burst 6 Writes" twice. Watch LSM flush immutable SSTables sequentially while B-Tree performs in-place 4KB page rewrites and page splits.',
      'Turn Bloom OFF, then click "GET ghost:999 (Miss)"—watch LSM scan EVERY SSTable on disk! Now turn Bloom ON and click "GET ghost:999" again: 0 disk seeks!',
      'Click "Run Compaction" to watch LSM merge multiple SSTables and drop overwritten key versions, reclaiming space and reducing read amplification.',
    ],
    sections: [
      {
        id: 'ch4-s1',
        heading: '4.1 Log-Structured Merge-Trees (LSM-Trees & SSTables)',
        lead: 'Appending to a file is the fastest thing a disk can do. LSM-Trees build an entire database out of sorted append-only files.',
        paragraphs: [
          'Imagine building the simplest possible database: an append-only log file where `PUT k=v` appends one line to the end. Writes are `O(1)` sequential I/O—blazingly fast—but reads are `O(N)` full scans. Adding an in-memory hash index (Bitcask) makes reads `O(1)`, but requires all keys to fit in RAM and breaks range queries.',
          'LSM-Trees solve both limits with three structures: (1) Every write appends to an on-disk Write-Ahead Log (`WAL`) for crash durability and inserts into an in-memory sorted tree (`MemTable`, e.g., Red-Black tree or SkipList). (2) When the MemTable reaches a threshold (e.g., 64 MB), it flushes sequentially to disk as an immutable Sorted String Table (`SSTable`) with a sparse in-memory index. (3) Background Compaction merges overlapping SSTables (like merge-sort), discarding overwritten/deleted tombstones.',
          'On a read (`GET k`), the engine checks MemTable → newest SSTable (L0) → older SSTables (L1, L2...). If `k` does NOT exist, checking every level would be slow—which is why every SSTable ships with a tiny in-memory **Bloom Filter** that answers "definitely NOT here" with zero disk I/O!',
        ],
        codeBlock: {
          lang: 'text',
          title: 'LSM-Tree Write & Read Path (RocksDB / Cassandra / ScyllaDB)',
          code: `WRITE path (sequential, ultra-fast):
  1. Append to WAL on disk (crash recovery)
  2. Insert into RAM MemTable (sorted SkipList)
  3. When MemTable > 64MB -> flush sequentially to L0 SSTable (immutable)
  4. Async background compaction merges L0 -> L1 -> L2... (drops old versions)

READ path (newest -> oldest):
  1. Check MemTable -> found? return!
  2. For each SSTable: check Bloom Filter in RAM -> if "NO", skip disk read!
  3. Binary search sparse index -> read exact disk block`,
        },
      },
      {
        id: 'ch4-s2',
        heading: '4.2 B-Trees: In-Place Pages & Predictable Reads',
        lead: 'B-Trees are the workhorse behind PostgreSQL, MySQL InnoDB, and SQLite—designed around fixed-size 4KB–16KB disk pages.',
        paragraphs: [
          'Unlike LSM-Trees’ variable-sized immutable segments, a B-Tree divides the disk into fixed-size pages (typically 8 KB in Postgres, 16 KB in InnoDB) organized in a balanced tree of keys and child page pointers. A 4-level B-Tree with a branching factor of 500 can index up to 256 TB of data in just 3–4 page lookups (and the top levels stay pinned in RAM!).',
          'Updating an existing key overwrites the value inside its existing page. Inserting into a full page splits it into two half-full pages and updates the parent pointer. Because overwriting pages in place risks corruption if power fails mid-split, B-Trees ALSO write every change to a Write-Ahead Log (`WAL` / redo log) first—meaning each logical write is written twice (to WAL + to the 8KB page, causing **write amplification**).',
          'Where B-Trees shine: every key lives in exactly ONE place in the index (making transactional row locks and consistent point-read latency much simpler), and there are no sudden background compaction storms stealing disk bandwidth.',
        ],
        checkpoint: {
          question: 'Why does inserting random UUIDv4 primary keys hurt B-Tree write performance far more than sequential ULID/UUIDv7 keys?',
          answer:
            'Random UUIDv4 keys land on random leaf pages across the entire B-Tree—causing constant cache misses, random 8KB dirty-page flushes, and frequent 50%-full page splits (fragmentation). Sequential UUIDv7/ULIDs append cleanly to the rightmost leaf page.',
        },
      },
      {
        id: 'ch4-s3',
        heading: '4.3 OLTP vs. OLAP & Column-Oriented Storage',
        lead: 'Row stores read whole records fast; column stores compress and scan billions of values in milliseconds.',
        paragraphs: [
          'Operational OLTP queries touch a few rows by primary key (`SELECT * FROM orders WHERE id = 42`) and want all columns of that row stored together. Analytical OLAP queries (`SELECT region, SUM(revenue) FROM orders WHERE year = 2026 GROUP BY region`) touch 500 million rows—but only 3 out of 120 columns!',
          'If you run that analytical scan on a row-oriented OLTP database, disk I/O wastes 97% of bandwidth reading 117 irrelevant columns from every row. Column-oriented formats (Apache Parquet, ORC, ClickHouse, BigQuery, Snowflake) store each column’s values contiguously in separate files/blocks.',
          'Storing one column together unlocks two massive multipliers: (1) queries ONLY read the 3 columns they actually need, and (2) values in one column share the same type and repeat heavily (e.g., `country_code`, `status`), enabling Run-Length Encoding (RLE), dictionary encoding, and CPU SIMD vectorized execution straight on compressed columns.',
        ],
        diagram: {
          title: 'Row-Oriented (OLTP) vs. Column-Oriented (OLAP) Disk Layout',
          caption: 'Click either storage layout to compare what disk blocks get read for a `SUM(price)` query.',
          height: 210,
          nodes: [
            {
              id: 'oltp',
              label: 'Row Store (Postgres)',
              sublabel: '[id, user, country, price, notes...]',
              x: 24,
              y: 46,
              w: 296,
              h: 112,
              tone: 'accent',
              detail: 'Each row is packed contiguously. Fetching 1 user = 1 fast seek. Running SUM(price) across 100M rows forces reading `user`, `country`, `notes` too!',
              failureMode: 'Running heavy BI/analytics queries on your production OLTP replica evicts the hot OLTP buffer pool from RAM.',
            },
            {
              id: 'olap',
              label: 'Column Store (Parquet / ClickHouse)',
              sublabel: 'col_price: [49, 19, 49, 99...] (RLE)',
              x: 560,
              y: 46,
              w: 296,
              h: 112,
              tone: 'emerald',
              detail: 'Each column lives in its own compressed block. `SUM(price)` reads ONLY `col_price` (97% less I/O) and sums values with vectorized SIMD instructions.',
              failureMode: 'Updating 1 single row in place is expensive because its columns are scattered across immutable compressed blocks.',
            },
          ],
          edges: [{ from: 'oltp', to: 'olap', label: 'ETL / CDC -> Parquet', dashed: true, tone: 'emerald' }],
        },
      },
      {
        id: 'ch4-s4',
        heading: '4.4 Hash Indexes (Bitcask), Crash Recovery & Compaction Strategies',
        lead: 'Before SSTables, append-only hash logs (Bitcask) showed how fast sequential I/O can be—and LSM compaction strategies dictate real-world write vs. space trade-offs.',
        paragraphs: [
          'Riak’s **Bitcask** storage engine keeps an in-memory hash map mapping every key to its exact byte offset in an append-only segment file on disk. Writes are 1 sequential append; reads are 1 disk seek! To prevent running out of disk, closed segments are compacted (deduplicated) and merged in the background, with tombstones marking deletes and snapshots speeding up crash recovery. Its two hard limits: all keys must fit in RAM, and range queries (`k1..k2`) are impossible.',
          'LSM-Trees overcome both limits with sorted SSTables—and choose between two major compaction strategies: **Size-Tiered Compaction** (Cassandra default: merges similarly sized SSTables together; great for write throughput, but temporarily needs up to 2× free disk space during huge compactions) and **Leveled Compaction** (RocksDB / LevelDB default: splits key ranges into non-overlapping fixed-size L1/L2/L3 levels; lower space amplification and predictable read latency, at slightly higher write amplification).',
        ],
      },
      {
        id: 'ch4-s5',
        heading: '4.5 Secondary, Covering, Geospatial & Full-Text Inverted Indexes',
        lead: 'Primary key lookups are easy—real applications query by email, 2D map bounding boxes, and typo-tolerant full-text search.',
        paragraphs: [
          'A **Secondary Index** maps a non-unique attribute (e.g., `country`) back to rows. Normally it stores a pointer to the row in a **Heap File** (extra random disk seek per matching row). A **Clustered Index** (MySQL InnoDB primary key) stores the actual row directly inside the B-Tree leaf; a **Covering Index** (`CREATE INDEX ... INCLUDE (email, plan)` in Postgres) copies select extra columns into the secondary index leaf so queries become blazing-fast **Index-Only Scans**!',
          'Standard 1D B-Trees cannot efficiently query 2D coordinates (`lat BETWEEN a AND b AND lon BETWEEN c AND d`). Geospatial engines (PostGIS, Uber H3, Google S2) use **R-Trees** or space-filling curves (**Geohash**) to map 2D neighborhoods onto 1D index prefixes. Full-text search engines (**Lucene / Elasticsearch**) invert the index—mapping normalized words via an in-memory **Finite State Transducer (FST)** to compressed document-ID posting lists, supporting fuzzy edit-distance queries and BM25 ranking.',
        ],
        miniLabId: 'index-zoo',
      },
      {
        id: 'ch4-s6',
        heading: '4.6 Data Warehousing (Star/Snowflake), Materialized Views & In-Memory DBs',
        lead: 'Analytics schemas optimize for scanning fact tables fast—while in-memory DBs prove RAM’s biggest advantage isn’t avoiding disk reads, it’s avoiding serialization!',
        paragraphs: [
          'Analytical data warehouses typically arrange tables in a **Star Schema**: a massive central **Fact Table** (billions of events/sales with foreign keys + numeric metrics) surrounded by smaller **Dimension Tables** (`dim_product`, `dim_store`, `dim_date`—the "rays" of the star). Splitting dimensions into sub-dimensions creates a **Snowflake Schema** (more normalized, slightly harder to query). When the exact same aggregation runs thousands of times a day, precomputing it as a **Materialized View** or **Data Cube (OLAP Cube)** trades write/refresh cost for instant reads.',
          'What about **In-Memory Databases** (Redis, VoltDB, Memcached)? Counter-intuitively, their biggest speed advantage over disk DBs isn’t avoiding disk reads (an OS page cache already keeps hot disk blocks in RAM!). Their real advantage is avoiding the CPU overhead of encoding/decoding in-memory data structures (priority queues, sets, hash maps) into binary disk-page formats—while still achieving durability via append-only logs (Redis AOF) and periodic snapshots.',
        ],
        checkpoint: {
          question: 'Why does PostgreSQL’s OS page cache NOT make Postgres just as fast as Redis for an in-memory leaderboard (`ZADD` / `ZRANGE`)?',
          answer:
            'Because even when Postgres pages sit in RAM, every read/write still parses fixed-size 8KB B-Tree pages, checks MVCC tuple visibility headers, and logs WAL records—whereas Redis manipulates native C skiplists and hash tables directly in memory with zero page-serialization overhead.',
        },
      },
    ],
    tradeoffs: [
      {
        option: 'LSM-Tree (SSTables + Compaction)',
        bestFor: 'Write-heavy workloads, high compression, time-series / append-heavy ingestion',
        tradeoff: 'Compaction CPU/IO spikes; point reads may check multiple SSTable levels without Bloom hits',
        examples: 'RocksDB, Cassandra, ScyllaDB, Pebble, LevelDB',
      },
      {
        option: 'B-Tree (In-Place Pages)',
        bestFor: 'Read-heavy OLTP, predictable tail latency, transactional row locks',
        tradeoff: 'Higher write amplification (page rewrites + WAL), page fragmentation on random keys',
        examples: 'PostgreSQL, MySQL InnoDB, SQLite, Oracle',
      },
      {
        option: 'Column-Oriented Storage',
        bestFor: 'Analytics scanning millions of rows across a handful of columns (`SUM`, `GROUP BY`)',
        tradeoff: 'Expensive single-row updates; data is usually batch-appended in immutable blocks',
        examples: 'Parquet, Iceberg, ClickHouse, BigQuery, Snowflake',
      },
    ],
    drills: [
      {
        id: 'ch4-d1',
        tag: 'LSM-Tree Internals',
        prompt:
          'Your RocksDB-backed microservice receives 80% reads for keys that do NOT exist in the database (cache-miss checks), and disk read IOPS are maxed out. What LSM-Tree structure directly eliminates almost all of those wasted SSTable disk reads?',
        options: [
          'Increasing the Write-Ahead Log (WAL) size',
          'Enabling / sizing per-SSTable Bloom filters in memory',
          'Switching from hash partitioning to range partitioning',
          'Disabling background compaction completely',
        ],
        correctIndex: 1,
        explanation:
          'Without Bloom filters, a lookup for a nonexistent key probes every SSTable down to the oldest level. A Bloom filter answers "definitely NOT in this SSTable" in RAM with zero false negatives.',
      },
      {
        id: 'ch4-d2',
        tag: 'B-Tree Performance',
        prompt:
          'Your PostgreSQL `events` table uses a random `UUIDv4` primary key and now holds 400M rows. Insert throughput has dropped 4× and index size has bloated massively. Why does switching to time-ordered `UUIDv7` fix this?',
        options: [
          'UUIDv7 is 4 bytes instead of 16 bytes',
          'Random UUIDv4 inserts scatter across random B-Tree leaf pages (causing cache misses and frequent page splits), while time-ordered UUIDv7 appends to the rightmost hot leaf page',
          'PostgreSQL switches from B-Tree to LSM-Tree automatically when using UUIDv7',
          'UUIDv7 skips the Write-Ahead Log',
        ],
        correctIndex: 1,
        explanation:
          'B-Trees stay fast when writes hit a small hot working set of leaf pages in RAM. Time-ordered keys (UUIDv7 / ULID / Snowflake IDs) concentrate inserts on the newest leaf page instead of thrashing the whole index.',
      },
      {
        id: 'ch4-d3',
        tag: 'OLAP Columnar Scans',
        prompt:
          'Your 100-column `orders` table has 2 billion rows stored as Parquet in S3. An analyst runs `SELECT status, COUNT(*) FROM orders GROUP BY status`. Why does it finish in 3 seconds instead of scanning terabytes?',
        options: [
          'Parquet uses a B-Tree index on every column',
          'Parquet is column-oriented—the query engine reads ONLY the compressed `status` column blocks (skipping the other 99 columns) and uses dictionary/RLE compression',
          'S3 runs SQL queries inside hardware NICs',
          'Parquet caches all 2 billion rows in browser localStorage',
        ],
        correctIndex: 1,
        explanation:
          'Columnar storage lets query engines prune 99% of irrelevant columns and operate directly on tightly compressed dictionary/RLE-encoded column vectors.',
      },
      {
        id: 'ch4-d4',
        tag: 'Covering Indexes',
        prompt:
          'Your hot query `SELECT email, plan FROM users WHERE country = $1` uses `idx_users_country`, yet `EXPLAIN ANALYZE` shows 1,200 random heap-page fetches taking 85ms. How can you turn this into a 2ms Index-Only Scan without changing the query?',
        options: [
          'Drop `idx_users_country` to force a full sequential table scan',
          'Create a Covering Index: `CREATE INDEX idx_country_cov ON users(country) INCLUDE (email, plan)` so all requested columns sit right inside the index leaf pages',
          'Increase `WAL` segment size to 1 GB',
          'Disable `VACUUM`',
        ],
        correctIndex: 1,
        explanation:
          'Including `email` and `plan` in the index leaf allows Postgres to answer the entire query directly from the index (Index-Only Scan) with zero random heap lookups.',
      },
      {
        id: 'ch4-d5',
        tag: 'LSM Compaction Strategies',
        prompt:
          'Your Cassandra node has 60% disk utilization under Size-Tiered Compaction, and suddenly runs completely out of disk space during a major compaction even though logical dataset size didn’t double. Why, and what fixes it?',
        options: [
          'Bloom filters consumed 40% of the SSD',
          'Size-Tiered Compaction merges large overlapping SSTables into a new giant SSTable before deleting the old ones (needing up to ~50% free disk headroom); switching to Leveled Compaction drastically lowers peak space amplification',
          'WAL files can never be deleted',
          'B-Tree page splits doubled the disk size',
        ],
        correctIndex: 1,
        explanation:
          'Size-Tiered Compaction requires huge free disk headroom to write merged copies before unlinking old SSTables; Leveled Compaction keeps small non-overlapping level files with ~10% space overhead.',
      },
    ],
  },
  {
    id: 5,
    part: 'Part I: Foundations',
    title: 'Encoding and Evolution',
    ed1Ref: '1st Ed: Ch. 4',
    readTime: '22 min',
    priority: 'Essential',
    tagline:
      'At massive scale you never take downtime to upgrade every server at once—old and new code coexist in rolling deploys, databases, and queues, demanding both forward and backward compatibility.',
    keywords: ['Protobuf', 'Avro', 'JSON', 'schema evolution', 'rolling upgrade', 'backward compatibility', 'forward compatibility', 'RPC'],
    objectives: [
      'Master the difference between Backward Compatibility (new reads old) and Forward Compatibility (old reads new).',
      'Understand how Protobuf field tags and Avro Schema Registry encode compact binary payloads safely across versions.',
      'Spot the subtle Read-Modify-Write unknown-field data-loss bug during rolling deployments.',
    ],
    mentalModel: [
      'Backward compatibility = new code (`v2`) reads data written by old code (`v1`). Forward compatibility = old code (`v1`) safely reads data written by new code (`v2`), ignoring fields it doesn’t recognize.',
      'Binary schema formats (Protobuf tags, Avro writer/reader schemas) cut wire size by 50–75% and enforce evolution rules—never change a field’s tag number or reuse a deleted tag!',
      'Data outlives code: rows persisted 4 years ago in Postgres or messages queued in Kafka must still deserialize cleanly across dozens of deployments.',
    ],
    scaleTrap:
      'During a rolling upgrade, `v2` writes a new optional field `tier` to a DB blob; an older `v1` server reads that row, updates `last_login`, and writes the whole blob back—silently erasing `tier`!',
    simAfterSectionIndex: 1,
    simTitle: 'Rolling Upgrade & Schema Compatibility Lab',
    simSubtitle:
      'Test schema mutations across JSON, Protobuf, and Avro while v1 and v2 servers share the same DB/Kafka stream simultaneously.',
    labExperiments: [
      'Keep Protobuf + "Add optional field tier", then toggle "v1 Unknown Fields on R-M-W" to "Dropped (Bug!)" to see the hidden rolling-deploy data loss.',
      'Select "Rename name → full_name (keep tag 2)" and switch between JSON and Protobuf—notice why Protobuf stays 100% compatible while JSON breaks v1!',
      'Select "Add REQUIRED field" and see why adding a non-default required field breaks Backward Compatibility for all existing stored data.',
    ],
    sections: [
      {
        id: 'ch5-s1',
        heading: '5.1 Why Rolling Upgrades Require Two-Way Compatibility',
        lead: 'Data flows across Databases, REST/gRPC RPCs, and Async Queues—and in all three, v1 and v2 overlap in time.',
        paragraphs: [
          'In a zero-downtime rolling deploy across 200 servers, you replace pods a few at a time. For 15 minutes (or hours during a canary rollout), `v1` and `v2` servers handle traffic side-by-side. Mobile clients are even slower—users may run a 1-year-old app version against your brand-new backend.',
          'That overlap forces two distinct guarantees: **Backward compatibility** means `v2` code can parse payloads written by `v1` (easier, because the `v2` author knows `v1`’s schema). **Forward compatibility** means `v1` code—which was compiled months ago—can parse payloads written by `v2` without crashing, simply skipping fields it does not know about.',
          'The golden rule of zero-downtime schema changes is the **Expand-and-Contract** pattern: first deploy code that accepts both old and new schemas (expand), backfill/migrate data, and only remove the old field in a later release once zero `v1` readers remain (contract).',
        ],
        diagram: {
          title: 'The 3 Modes of Dataflow During a Rolling Deploy',
          caption: 'Click any dataflow mode to inspect its compatibility requirements and failure modes.',
          height: 215,
          nodes: [
            {
              id: 'db',
              label: 'Via Database',
              sublabel: 'Data outlives code',
              x: 20,
              y: 68,
              w: 210,
              h: 76,
              tone: 'violet',
              detail: 'Needs BOTH backward (v2 reading 3-year-old rows) and forward (v1 reading rows just written by v2 during rollout).',
              failureMode: 'Read-Modify-Write on v1 drops unknown v2 fields unless unknown fields are preserved or updates are column-scoped.',
            },
            {
              id: 'rpc',
              label: 'Via Services (REST / gRPC)',
              sublabel: 'Client ↔ Server',
              x: 335,
              y: 68,
              w: 210,
              h: 76,
              tone: 'accent',
              detail: 'Usually servers upgrade first, then clients—requiring backward compatibility on requests and forward compatibility on responses.',
              failureMode: 'Breaking mobile clients that haven’t updated from the App Store in 18 months.',
            },
            {
              id: 'async',
              label: 'Via Async Queues (Kafka)',
              sublabel: 'Producer → Consumer',
              x: 650,
              y: 68,
              w: 210,
              h: 76,
              tone: 'amber',
              detail: 'Decouples producers and consumers in time; messages sit in Kafka for days/weeks, requiring a Schema Registry to enforce compatibility.',
              failureMode: 'Deploying a breaking producer schema poisons the Kafka topic and crash-loops every downstream consumer group ("poison pill").',
            },
          ],
          edges: [
            { from: 'rpc', to: 'db', label: 'Persist', dashed: true },
            { from: 'rpc', to: 'async', label: 'Emit event', dashed: true },
          ],
        },
      },
      {
        id: 'ch5-s2',
        heading: '5.2 Binary Encodings: Protobuf Field Tags vs. Avro Schema Resolution',
        lead: 'JSON repeats every field name in every single message. Schema-driven binary encodings replace names with 1-byte tags or zero tags.',
        paragraphs: [
          'In **Protocol Buffers** (and Thrift), you assign every field a permanent integer tag (`string name = 2;`). On the wire, the field name `"name"` is NEVER sent—only a compact varint containing tag `2` + wire type + length + bytes. This makes renaming a field in code completely safe, while making **tag reuse** catastrophic (old stored bytes under tag `3` get decoded as the wrong type!).',
          'In **Apache Avro**, the binary payload contains NO field names AND NO field tags at all—just concatenated raw values! To decode it, the reader needs BOTH the *writer’s schema* (the exact version used when encoding, identified by a 4-byte Schema Registry ID at the start of the message or file header) and its own *reader’s schema*. Avro maps fields by name (or aliases) at read time—making it extraordinarily compact for huge Hadoop/Parquet/Kafka batches.',
        ],
        codeBlock: {
          lang: 'protobuf',
          title: 'Safe Protobuf Schema Evolution Rules',
          code: `message UserProfile {
  int64  user_id   = 1;
  string full_name = 2;  // Safe rename! Wire only uses tag 2.
  reserved 3;            // NEVER reuse deleted tag #3!
  reserved "legacy_pin";
  string tier      = 4;  // New field MUST be optional / have default.
}`,
        },
        checkpoint: {
          question: 'Why must you add `reserved 3;` when removing field tag 3 from a `.proto` file?',
          answer:
            'So a teammate 2 years later doesn’t accidentally assign tag `3` to a brand-new field of a different type—which would silently corrupt deserialization of historical rows or Kafka events.',
        },
      },
      {
        id: 'ch5-s3',
        heading: '5.3 RPC Is Not a Local Function Call',
        lead: 'Never hide network calls behind abstractions that pretend they behave like in-memory method calls.',
        paragraphs: [
          'A local function call either succeeds or throws cleanly in nanoseconds. A network RPC can time out with an unknown outcome (did the server execute it or not?), return wildly unpredictable latency, and serialize across languages and versions.',
          'Modern RPC frameworks (gRPC, Connect, Finagle) succeed precisely because they STOP pretending RPC is local: they make timeouts, cancellation contexts, streaming, retries, and explicit Protobuf schemas first-class citizens.',
        ],
      },
      {
        id: 'ch5-s4',
        heading: '5.4 Wire-Level Binary Encoding: Varints, Thrift & Avro Containers',
        lead: 'Why is a Protobuf message 3× smaller than JSON? Understanding varints, field tags, and Avro writer schemas demystifies binary protocols.',
        paragraphs: [
          'In **Protobuf** and **Thrift CompactProtocol**, small integers don’t waste 8 bytes—they use **Base-128 Varints** (the top bit of each byte says whether another byte follows, so numbers `< 128` take just 1 single byte!). Each field prefix packs `(field_tag << 3) | wire_type` into a single header byte—telling an older `v1` decoder the exact byte length to skip if it doesn’t recognize a new `v2` field tag!',
          '**Apache Avro** takes compactness even further by omitting field tags altogether. How does the reader know where each field starts? For huge batch files (Hadoop/Parquet/Avro Object Container Files), the writer schema is embedded *once* in the file header for millions of rows. For individual Kafka messages, each message carries a tiny 5-byte magic prefix + Schema Registry ID, and the consumer fetches the exact writer schema once and caches it in memory.',
        ],
      },
      {
        id: 'ch5-s5',
        heading: '5.5 Message-Passing Dataflow & Distributed Actors',
        lead: 'Asynchronous brokers and distributed Actor frameworks decouple sender and receiver in time—while still needing schema evolution discipline.',
        paragraphs: [
          'Compared to synchronous RPC, **Message-Passing** (Kafka, RabbitMQ, SQS) buffers messages if a consumer crashes, supports fan-out to multiple subscribers, and lets senders fire-and-forget without blocking on slow downstream services. Because messages can sit in topics or dead-letter queues for days, every producer schema change MUST remain backward compatible with consumers.',
          '**Distributed Actor Frameworks** (Erlang/Elixir OTP, Akka, Microsoft Orleans, Cloudflare Durable Objects) model concurrency as lightweight single-threaded actors communicating strictly by asynchronous messages—transparently scaling across multiple physical nodes. The exact same rolling-upgrade rules apply: during a deploy, an old `v1` actor on Node 1 will exchange serialized messages with a new `v2` actor on Node 2!',
        ],
      },
    ],
    tradeoffs: [
      {
        option: 'JSON / Text Formats',
        bestFor: 'Public HTTP APIs, browser clients, debugging ease, loose coupling across orgs',
        tradeoff: 'Verbose wire size (repeats field names), 64-bit integer precision issues in JS, slower parsing',
        examples: 'REST APIs, GraphQL, browser payloads',
      },
      {
        option: 'Protocol Buffers / Thrift',
        bestFor: 'Internal microservice RPCs (gRPC), compact wire size, strict field-tag evolution',
        tradeoff: 'Requires `.proto` schema to read; never change or reuse field tag numbers',
        examples: 'gRPC, Envoy, internal Google/Meta services',
      },
      {
        option: 'Apache Avro',
        bestFor: 'High-volume Kafka streams and data lakes with Schema Registry',
        tradeoff: 'Requires writer schema ID + Schema Registry lookup to decode payloads',
        examples: 'Kafka + Confluent Schema Registry, data lake ingestion',
      },
    ],
    drills: [
      {
        id: 'ch5-d1',
        tag: 'Rolling Upgrade Bug',
        prompt:
          'During a rolling deploy of a service that reads a Protobuf blob from a database, updates `last_login`, and writes the whole blob back, `v2` adds a new optional field `tier`. While 50% of servers are still on `v1`, newly upgraded users randomly lose their `tier` value. Why?',
        options: [
          'Protobuf is not backward compatible with optional fields',
          '`v1` servers decoded the blob, dropped the unknown `tier` field (or failed to preserve unknown fields), and re-encoded the object back to the DB',
          'Adding an optional field requires a full table lock',
          '`v2` servers cannot read data written by `v1` servers',
        ],
        correctIndex: 1,
        explanation:
          'Even when `v1` can read `v2` data (forward compatibility), read-modify-write cycles on older code silently wipe unknown fields unless unknown fields are preserved or updates are column/patch-scoped.',
      },
      {
        id: 'ch5-d2',
        tag: 'Protobuf Wire Format',
        prompt:
          'Which of the following Protobuf schema changes is 100% safe (both forward AND backward compatible) during a live zero-downtime rolling deploy?',
        options: [
          'Changing field `user_id` from `int32` to `string` on the same tag `1`',
          'Renaming `string name = 2;` to `string display_name = 2;` (keeping tag `2` and type `string`)',
          'Reusing deleted tag `3` for a new `bool is_vip` field',
          'Adding a mandatory required field without a default value',
        ],
        correctIndex: 1,
        explanation:
          'Protobuf wire payloads encode only field tag numbers and wire types—never field names. Renaming a field while preserving its tag number and type is completely wire-compatible.',
      },
      {
        id: 'ch5-d3',
        tag: 'Schema Evolution Process',
        prompt:
          'You want to rename a heavily used database column `price_cents` to `amount_cents` on a 500M-row Postgres table with zero downtime. What is the right Expand-and-Contract sequence?',
        options: [
          'Run `ALTER TABLE RENAME COLUMN` directly during peak traffic and redeploy the app',
          '1) Add `amount_cents` + dual-write both columns; 2) Backfill old rows in batches; 3) Switch reads to `amount_cents`; 4) Stop writing & drop `price_cents` in a later deploy',
          'Drop `price_cents` first, then recreate the table',
          'Pause all customer writes for 2 hours while migrating',
        ],
        correctIndex: 1,
        explanation:
          'Expand-and-Contract ensures every step is backward and forward compatible with the currently running code version, avoiding outages during multi-minute rollouts.',
      },
      {
        id: 'ch5-d4',
        tag: 'Avro vs. Protobuf',
        prompt:
          'Your data platform dumps 500 million dynamically generated database rows per hour into immutable archive files where schemas are auto-generated from SQL table columns (no hand-maintained `.proto` tag numbers). Why is Apache Avro often preferred over Protobuf here?',
        options: [
          'Protobuf cannot encode strings',
          'Avro has no manual field tag numbers to maintain—you embed the auto-generated writer schema once in the file header and resolve fields cleanly by name/alias on read',
          'Avro files are plain human-readable JSON',
          'Avro skips compression completely',
        ],
        correctIndex: 1,
        explanation:
          'Because Avro maps fields by name/alias using writer+reader schemas instead of manually curated integer tags, it integrates cleanly with dynamically exported database schemas and Schema Registries.',
      },
      {
        id: 'ch5-d5',
        tag: 'RPC vs. Local Calls',
        prompt:
          'Why did older "transparent RPC" frameworks (Java RMI, CORBA, DCOM) that tried to make network calls look identical to local object method calls fall out of favor at scale?',
        options: [
          'They ran too fast on modern CPUs',
          'Hiding the network obscures timeouts, partial failures, idempotency, latency spikes, and cross-version schema evolution—leading engineers to write fragile loops that trigger N+1 RPC storms and silent failures',
          'TCP does not support object serialization',
          'Modern languages cannot call remote servers',
        ],
        correctIndex: 1,
        explanation:
          'Good distributed RPC frameworks (gRPC, Connect) make network boundaries explicit—surfacing deadlines, cancellation, retries, and explicit wire schemas.',
      },
    ],
  },
];

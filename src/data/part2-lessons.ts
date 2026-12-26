import { ChapterData } from './types';

export const PART2_CHAPTERS: ChapterData[] = [
  {
    id: 6,
    part: 'Part II: Distributed Data',
    title: 'Replication',
    ed1Ref: '1st Ed: Ch. 5',
    readTime: '32 min',
    priority: 'Core for Scale',
    tagline:
      'Copying data across machines gives read scalability, geographic proximity, and fault tolerance—but asynchronous replication lag introduces subtle anomalies you must design around.',
    keywords: ['leader', 'follower', 'replication lag', 'read-your-writes', 'monotonic reads', 'quorum', 'split-brain', 'multi-leader', 'leaderless', 'CRDT'],
    objectives: [
      'Compare Single-Leader (Sync vs. Semi-Sync vs. Async), Multi-Leader, and Leaderless (Dynamo Quorum) replication.',
      'Diagnose and fix the three classic async replication lag bugs: Read-Your-Writes, Monotonic Reads, and Consistent Prefix Reads.',
      'Reason about Leaderless Quorums (`W + R > N`), read repair, sloppy quorums, and concurrent write conflicts (LWW vs. CRDTs).',
    ],
    mentalModel: [
      'Synchronous replication to ALL followers guarantees zero data loss on failover, but stalls the entire system if ONE follower hiccups. Real systems use **Semi-Synchronous** (1 sync + N async) or pure Async.',
      'Async replication lag breaks user expectations in 3 ways: not seeing your own just-saved edit (Read-Your-Writes), seeing time jump backward when hitting different followers (Monotonic Reads), and seeing answers before questions (Consistent Prefix).',
      'Leaderless Dynamo-style stores (Cassandra, DynamoDB) use overlapping quorums (`W + R > N`) plus Read Repair and Anti-Entropy—but sloppy quorums and concurrent writes still require conflict resolution.',
    ],
    scaleTrap:
      'A user edits their profile (hits Primary), reloads the page, and hits a lagging Read Replica 800ms behind—seeing their old profile and assuming the save silently failed.',
    simAfterSectionIndex: 1,
    simTitle: 'Replication Lag, Failover & Leaderless Quorum Lab',
    simSubtitle:
      'Test Async vs. Semi-Sync failover data loss, trigger Read-Your-Writes violations, and tune `N`, `W`, and `R` quorums interactively.',
    labExperiments: [
      'In Async mode, click "Write to Leader" twice, then click "Read Follower B" to trigger a Read-Your-Writes violation. Now click "Crash Leader" and "Promote Follower A"—observe permanent data loss!',
      'Click Reset, switch to "Semi-Sync (1 Sync)", write twice, then crash & promote Follower A—observe ZERO lost writes!',
      'Switch to the "Leaderless Quorums" tab and test `N=5, W=2, R=2` (no overlap → stale reads!) vs. `N=5, W=3, R=3` (guaranteed overlap, tolerates 2 node failures).',
    ],
    sections: [
      {
        id: 'ch6-s1',
        heading: '6.1 Single-Leader Replication & Failover Hazards',
        lead: 'One Primary accepts all writes and streams an ordered replication log (WAL / binlog) to Read Replicas.',
        paragraphs: [
          'Single-leader replication is the default backbone of PostgreSQL, MySQL, and MongoDB replica sets. Every write lands on the Leader, which appends it to its Write-Ahead Log (`WAL`) or logical row log and ships those changes to Followers. Read-heavy apps scale horizontally by adding async Read Replicas.',
          'How should replication logs be shipped? Statement-based replication (shipping raw SQL) breaks on nondeterministic functions like `NOW()` or `RAND()`. Physical WAL shipping (byte offsets on disk) is fast and exact, but tightly couples leader and follower engine versions. Logical (row-based) replication ships row deltas (`INSERT/UPDATE/DELETE`), enabling zero-downtime major upgrades and Change Data Capture (CDC).',
          'Failover is where things get dangerous: if the Leader dies under async replication and a lagging Follower gets promoted, un-replicated writes are discarded (or worse, if the old Leader comes back thinking it is still Leader, you get **Split-Brain**—two leaders accepting conflicting writes simultaneously!). Production systems guard failover with fencing/STONITH and consensus-backed election (Ch. 10).',
        ],
        diagram: {
          title: 'The Three Replication Lag Anomalies',
          caption: 'Click any anomaly box to inspect what the user sees and the exact production fix.',
          height: 220,
          nodes: [
            {
              id: 'ryw',
              label: 'Read-Your-Writes',
              sublabel: 'Own edit vanishes',
              x: 24,
              y: 68,
              w: 230,
              h: 82,
              tone: 'coral',
              detail: 'User writes to Leader, immediately refreshes, and hits an async Follower that hasn’t received the write yet.',
              failureMode: 'Fix: Route a user’s reads to the Leader for ~5s after they write, OR pass the write’s WAL LSN/timestamp so replicas wait until caught up.',
            },
            {
              id: 'mono',
              label: 'Monotonic Reads',
              sublabel: 'Time moves backward',
              x: 325,
              y: 68,
              w: 230,
              h: 82,
              tone: 'amber',
              detail: 'Refresh #1 hits fresh Follower A (sees comment); Refresh #2 hits lagging Follower B (comment disappears!).',
              failureMode: 'Fix: Pin each user session to the same replica (e.g., `hash(user_id) % replicas`) so they never jump backward in lag.',
            },
            {
              id: 'prefix',
              label: 'Consistent Prefix',
              sublabel: 'Answer before question',
              x: 626,
              y: 68,
              w: 230,
              h: 82,
              tone: 'violet',
              detail: 'In sharded DBs, Partition 2 replicates faster than Partition 1—an observer reads Bob’s answer before Alice’s question.',
              failureMode: 'Fix: Keep causally related writes in the same partition (e.g., shard chat messages by `conversation_id`, not `message_id`).',
            },
          ],
          edges: [
            { from: 'ryw', to: 'mono', dashed: true },
            { from: 'mono', to: 'prefix', dashed: true },
          ],
        },
      },
      {
        id: 'ch6-s2',
        heading: '6.2 Multi-Leader & Leaderless Quorums (W + R > N)',
        lead: 'When you accept writes on more than one node simultaneously, write conflicts become inevitable.',
        paragraphs: [
          'Multi-leader replication puts a leader in each geographic region (US-East, EU-West, AP-South) so users write locally in 20ms while regions replicate asynchronously in the background. It is also how offline-first collaborative apps (Linear, Figma, Notion) work—each browser tab is a local leader! The catch: two users can edit the same field concurrently. Simple **Last-Write-Wins (LWW)** based on wall-clock timestamps silently drops concurrent edits; correctness-critical apps merge conflicts automatically using **CRDTs** (Conflict-Free Replicated Data Types) or operational transforms.',
          'Leaderless architectures (Amazon Dynamo, Cassandra, ScyllaDB, Riak) remove the leader entirely: the client (or coordinator) sends every write in parallel to `N` replicas and waits for `W` acknowledgments; on reads, it queries `R` replicas and returns the highest version number (repairing stale nodes via **Read Repair**).',
          'As long as `W + R > N` (classic default: `N=3, W=2, R=2`), the read set and write set MUST overlap on at least one up-to-date node. Watch out for **Sloppy Quorums** (hinted handoff): when nodes are temporarily unreachable, accepting writes on standby nodes preserves availability but temporarily breaks `W + R > N` freshness!',
        ],
        codeBlock: {
          lang: 'sql',
          title: 'Fixing Read-Your-Writes Cleanly with Postgres WAL LSN Tracking',
          code: `-- 1. On write (Primary), return the current WAL Log Sequence Number (LSN):
UPDATE users SET avatar_url = $1 WHERE id = $2;
SELECT pg_current_wal_lsn();  --> e.g. '0/16B3748' (save in user cookie/session)

-- 2. On immediate read, either route to Primary OR verify replica caught up:
SELECT pg_last_wal_replay_lsn() >= '0/16B3748'::pg_lsn AS is_fresh;
-- If false, fall back to Primary!`,
        },
        checkpoint: {
          question: 'Why does Cassandra’s popular `N=3, W=1, R=1` setting give blazing speed and high availability—at a serious consistency cost?',
          answer:
            'Because `W + R = 2 ≤ 3`! A write can succeed on Node 1 while a subsequent read hits Node 2 and returns stale data until async replication or background anti-entropy catches up.',
        },
      },
      {
        id: 'ch6-s3',
        heading: '6.3 Detecting Concurrent Writes with Version Vectors',
        lead: 'Wall clocks cannot tell you whether Write B overwrote Write A or happened concurrently with Write A.',
        paragraphs: [
          'Two writes are **causally related** if Write B knew about Write A (e.g., Client read `v1` and sent `v2` referencing `v1`). Two writes are **concurrent** if neither knew about the other—even if one happened 50ms later on wall-clock time!',
          'Instead of unreliable timestamps, leaderless databases track causality with **Version Vectors** (a map of `{ replica_id -> counter }` per key). When a client reads a key, it receives the version vector and passes it back on its next write. The database can then tell instantly whether a write safely supersedes an old value or must be preserved as a concurrent sibling for application/CRDT merging.',
        ],
      },
      {
        id: 'ch6-s4',
        heading: '6.4 Bootstrapping New Followers & Catch-Up Recovery',
        lead: 'You cannot simply `cp` files off a live database—adding a replica at scale requires consistent snapshots pinned to a exact WAL offset.',
        paragraphs: [
          'How do you spin up a brand-new 2 TB Read Replica without locking the primary database? Every modern engine follows the same 4-step dance: (1) Take a **consistent point-in-time snapshot** of the leader without locking writes (using MVCC or filesystem snapshots). (2) Copy that snapshot to the new follower node. (3) Record the exact log position (`WAL LSN` in Postgres, `binlog coordinates / GTID` in MySQL) associated with that snapshot. (4) Connect the follower to the leader and replay every WAL event since that exact coordinate until lag hits zero!',
          'Recovering a follower that crashed for 20 minutes uses the exact same mechanism—it requests all WAL entries since its last persisted offset. (Operational gotcha: if the leader already pruned old WAL segments before the dead follower came back, you must either archive WALs to S3 or re-bootstrap from a fresh snapshot!)',
        ],
      },
      {
        id: 'ch6-s5',
        heading: '6.5 Multi-Leader Topologies: Circular, Star & All-to-All',
        lead: 'When 3+ data centers all accept writes, how replication links are wired determines both fault tolerance and causal-ordering bugs.',
        paragraphs: [
          'In **Circular** and **Star** topologies, writes hop through intermediate leaders (`DC1 → DC2 → DC3`)—meaning a single dead data center severs replication between surviving regions! Most multi-leader systems therefore use **All-to-All** topology where every leader sends writes directly to every other leader.',
          'All-to-All has a famous subtle trap: because one network link (`DC1 → DC3`) may be slower than another (`DC1 → DC2 → DC3`), `DC3` can receive an `UPDATE` or `DELETE` **before** the original `INSERT` that created the row! Fixing out-of-order multi-leader delivery requires **Version Vectors** (and in practice, **Dotted Version Vectors** in Riak to prevent vector bloat across many clients).',
        ],
      },
      {
        id: 'ch6-s6',
        heading: '6.6 Anti-Entropy Merkle Trees, Sloppy Quorums & Hinted Handoff',
        lead: 'Read Repair only fixes keys that users actually read—how does Cassandra detect silent drift on cold keys across terabytes?',
        paragraphs: [
          'Leaderless databases run a background **Anti-Entropy** process that continuously compares replicas and copies missing data. Comparing 100 million keys one-by-one over the network would saturate bandwidth. Instead, each replica builds a **Merkle Tree** (hash tree) over its key range: two nodes compare just ONE 32-byte root hash! If the roots match, the entire terabyte range is 100% identical; if they differ, they descend ONLY the mismatched branches in `O(log N)` steps to pinpoint and sync the exact diverged keys.',
          'When a network glitch temporarily cuts off a key’s home replicas, **Sloppy Quorums** let the coordinator write to `W` *reachable standby nodes* instead (tagging each write with a **Hint** of its true home). Once the home node recovers, **Hinted Handoff** ships the buffered writes back. Sloppy quorums boost write availability, but remember: until handoff finishes, `W + R > N` no longer guarantees reading your latest write!',
        ],
        miniLabId: 'merkle-tree',
      },
    ],
    tradeoffs: [
      {
        option: 'Single-Leader (Semi-Sync / Async)',
        bestFor: 'Strong write ordering, conflict-free OLTP, most production SQL/NoSQL systems',
        tradeoff: 'Write throughput bounded by one leader; async failover can lose recent commits',
        examples: 'PostgreSQL, MySQL, MongoDB replica sets',
      },
      {
        option: 'Multi-Leader Replication',
        bestFor: 'Multi-region low-latency writes, offline-first collaborative software',
        tradeoff: 'Write conflicts are unavoidable (LWW drops data; CRDTs add modeling constraints)',
        examples: 'CouchDB, Figma / Automerge CRDTs, active-active geo-DBs',
      },
      {
        option: 'Leaderless (Dynamo Quorum `W+R>N`)',
        bestFor: 'Extreme write availability across AZs with zero leader failover pause',
        tradeoff: 'Concurrent write conflicts, read-repair overhead, sloppy quorums weaken freshness',
        examples: 'Cassandra, ScyllaDB, Riak, DynamoDB internals',
      },
    ],
    drills: [
      {
        id: 'ch6-d1',
        tag: 'Replication Lag',
        prompt:
          'A user posts a comment (written to the Primary DB) and immediately reloads the page, which routes reads to a random Read Replica lagging by 1.5 seconds. The user does not see their comment. Which guarantee was violated, and what is the cleanest fix?',
        options: [
          'Linearizability; switch the entire database to synchronous replication across all 10 replicas',
          'Read-Your-Own-Writes consistency; route a user’s reads to the primary (or check their write LSN) for a short window after they write',
          'Durability; increase the WAL flush interval',
          'Isolation; change transaction level to Read Uncommitted',
        ],
        correctIndex: 1,
        explanation:
          'Read-Your-Writes can be enforced without crippling write latency by pinning the user’s reads to the leader briefly after a write or checking the replica’s applied LSN.',
      },
      {
        id: 'ch6-d2',
        tag: 'Quorum Math',
        prompt:
          'A Cassandra cluster uses replication factor `N = 5` across 5 availability zones. You want strict quorum overlap (`W + R > N`), ultra-fast writes (`W = 2`), and resilience to zone outages. What is the MINIMUM `R` required, and how many downed nodes can a READ tolerate?',
        options: [
          '`R = 3`, tolerates 2 downed nodes',
          '`R = 4`, tolerates 1 downed node',
          '`R = 2`, tolerates 3 downed nodes',
          '`R = 5`, tolerates 0 downed nodes',
        ],
        correctIndex: 1,
        explanation:
          'For `W + R > N` with `N = 5` and `W = 2`, you need `R ≥ 4` (`2 + 4 = 6 > 5`). Waiting for 4 of 5 nodes means a read can tolerate at most `5 - 4 = 1` downed node.',
      },
      {
        id: 'ch6-d3',
        tag: 'Multi-Leader Conflicts',
        prompt:
          'Two users in New York and London edit the same shopping cart concurrently in a multi-leader database configured with Last-Write-Wins (LWW) using server wall clocks. User A adds "Laptop" and User B adds "Mouse" 20ms later. What happens?',
        options: [
          'Both items are automatically merged into the cart',
          'User B’s write silently overwrites User A’s write—the "Laptop" vanishes without error',
          'The database aborts both transactions via two-phase commit',
          'LWW guarantees zero data loss as long as NTP is enabled',
        ],
        correctIndex: 1,
        explanation:
          'LWW achieves convergence by throwing away concurrent writes with lower timestamps—silently losing data! Shopping carts need set-union CRDTs (Add-Wins Set) instead of LWW.',
      },
      {
        id: 'ch6-d4',
        tag: 'Sloppy Quorums',
        prompt:
          'A Dynamo-style cluster has `N=3, W=2, R=2` with Sloppy Quorums and Hinted Handoff enabled. During a brief network blip, 2 of a key’s 3 home nodes are unreachable, so the write succeeds on 1 home node + 1 standby node. Seconds later, the blip clears and a client reads from the 2 home nodes (`R=2`) BEFORE hinted handoff finishes. What does the client see?',
        options: [
          'Guaranteed fresh data because `W + R > N` always holds',
          'Potentially STALE data—because the sloppy quorum wrote to a standby node outside the home set, breaking strict overlap until hinted handoff completes!',
          'A guaranteed deadlock',
          'The database automatically converts to Single-Leader mode',
        ],
        correctIndex: 1,
        explanation:
          'Sloppy quorums trade freshness for write availability during outages: `W + R > N` only guarantees overlap when W and R talk to the SAME `N` home replicas.',
      },
      {
        id: 'ch6-d5',
        tag: 'Anti-Entropy Repair',
        prompt:
          'Why do Cassandra and DynamoDB use **Merkle Trees** during background anti-entropy repair between replicas holding 2 TB of data?',
        options: [
          'Merkle Trees compress SQL queries into JSON',
          'Comparing a single root hash instantly proves identical ranges; when drift exists, descending only mismatched subtrees locates the exact diverged keys in `O(log N)` instead of transferring terabytes over the network',
          'Merkle Trees replace the Write-Ahead Log on disk',
          'Merkle Trees prevent multi-leader write conflicts from occurring',
        ],
        correctIndex: 1,
        explanation:
          'Hash trees let two replicas detect and isolate exact key differences with minimal network overhead—even across huge datasets.',
      },
    ],
  },
  {
    id: 7,
    part: 'Part II: Distributed Data',
    title: 'Partitioning (Sharding)',
    ed1Ref: '1st Ed: Ch. 6',
    readTime: '28 min',
    priority: 'Core for Scale',
    tagline:
      'Partitioning horizontally splits terabytes of data and write QPS across nodes—but choosing the wrong partition key creates hot shards that melt your cluster.',
    keywords: ['sharding', 'partitioning', 'consistent hashing', 'virtual nodes', 'hot key', 'skew', 'rebalancing', 'secondary index', 'LSI', 'GSI'],
    objectives: [
      'Choose cleanly between Key-Range partitioning and Hash / Consistent Hashing based on range-scan vs. write-spread needs.',
      'Understand why `hash(k) % N` is catastrophic during cluster resizes and how Consistent Hashing + Virtual Nodes (or fixed partitions) fix rebalancing.',
      'Handle single hot keys (salting) and design Secondary Indexes (Local vs. Global) across sharded databases.',
    ],
    mentalModel: [
      'Key-Range partitioning keeps sorted keys contiguous (fast range scans like `WHERE ts BETWEEN t1 AND t2`), but monotonically increasing keys (`timestamp`, auto-increment `id`) hammer the single rightmost shard!',
      'Hash partitioning spreads writes uniformly and **Consistent Hashing with Virtual Nodes** moves only `~1/N` of keys when adding a node (versus `~(N-1)/N` for naive `hash % N`)—at the cost of losing cheap range queries.',
      'Hashing NEVER splits a single hot key (a celebrity or viral live event). You must salt/split hot keys at the app layer (`celeb#0..9`) or front them with caches.',
    ],
    scaleTrap:
      'You shard across 20 nodes by `hash(user_id)` and assume 20× capacity—then one enterprise customer or celebrity generates 35% of all cluster traffic, pinning 1 shard at 100% CPU while the other 19 idle.',
    simAfterSectionIndex: 1,
    simTitle: 'Consistent Hashing, Virtual Nodes & Hot-Shard Lab',
    simSubtitle:
      'Compare `hash(k) % N`, Consistent Hashing (with tunable vnodes), and Key Range; resize the cluster to measure key migration % and test Celebrity Hot-Key Skew.',
    labExperiments: [
      'Select `hash(k) % N` and click "+ Add Shard"—watch ~75–85% of all keys migrate! Now switch to Consistent Hashing and click "+ Add Shard" again (~20% moved!).',
      'Under Consistent Hashing, drop Virtual Nodes to `1` vs. `10`—watch how vnodes smooth out uneven ring spacing across shards.',
      'Turn on "Celebrity Hot Key" and watch 1 single shard turn red (`🔥 HOT SHARD`) even across 6+ shards. Then click "Salted Hot Key" to spread it evenly!',
    ],
    sections: [
      {
        id: 'ch7-s1',
        heading: '7.1 Key-Range vs. Hash Partitioning & Hot Spots',
        lead: 'The partition key is the single most irreversible decision in a sharded database design.',
        paragraphs: [
          'In **Key-Range Partitioning** (Bigtable, HBase, TiKV, CockroachDB), each partition owns a contiguous range of sorted keys—like volumes of an encyclopedia (`A–C`, `D–F`, ...). Range scans (`SELECT * WHERE sensor_id = 5 AND ts >= "2026-12-01"`) hit ONE single shard sequentially. The classic trap: if your primary key starts with `timestamp`, 100% of "today’s" writes slam the single newest partition! The fix is a **compound key** putting a high-cardinality prefix first: `(sensor_id, timestamp)` spreads writes across sensors while keeping each sensor’s timeline contiguous.',
          'In **Hash Partitioning** (DynamoDB, Cassandra, Redis Cluster), you hash the partition key and assign hash ranges to nodes. Now even sequential IDs or timestamps spread uniformly across all shards. The trade-off: adjacent keys live on completely different machines, so any range query must scatter-gather across EVERY shard.',
          'Even perfect hashing fails against **Single-Key Skew** (a Taylor Swift tweet, a Black Friday flash-sale SKU, or a huge enterprise tenant). Because one key hashes to one deterministic value, all traffic for that key hits one shard. The production pattern is **Key Salting**: append a random suffix `0..9` to hot keys on write (`sku:99#3`) and fan-out/merge across those 10 salted keys on read (only for flagged hot keys, not all keys!).',
        ],
      },
      {
        id: 'ch7-s2',
        heading: '7.2 Rebalancing: Why `hash(k) % N` Breaks Scaling',
        lead: 'Adding a node to a cluster should move `1/N` of the data—not 90% of the entire database.',
        paragraphs: [
          'If you route keys with `hash(key) % N` where `N` is the number of servers, changing `N` from 10 to 11 alters the modulo result for ~91% of all keys—forcing a massive network transfer storm right when your cluster is already overloaded and trying to scale out!',
          'Production databases solve rebalancing in two ways: (1) **Fixed Number of Partitions** (Elasticsearch, Riak, Couchbase, Kafka): create far more logical partitions than physical nodes upfront (e.g., 1,024 virtual shards across 10 servers) and simply transfer whole partitions when adding servers. (2) **Consistent Hashing with Virtual Nodes** (Cassandra, DynamoDB, Memcached): place nodes at multiple virtual points around a `0..2^32` ring; adding a node steals only a small slice from each neighbor (`~1/N` total movement).',
        ],
        checkpoint: {
          question: 'Why do Consistent Hashing implementations give every physical machine 16–256 "virtual nodes" on the ring instead of 1 point?',
          answer:
            'With only 1 point per server on a hash ring, random spacing creates huge imbalances (one server might accidentally own 45% of the ring!). Virtual nodes average out the spacing AND let beefier machines carry more vnodes than smaller machines.',
        },
      },
      {
        id: 'ch7-s3',
        heading: '7.3 Secondary Indexes Across Shards: Local vs. Global',
        lead: 'Primary-key lookups go straight to 1 shard—but querying by `email` or `status` forces a fundamental architectural choice.',
        paragraphs: [
          'Suppose your `cars` table is partitioned by `car_id`, and users search `WHERE color = "red"`. There are two ways to maintain that secondary index across shards:',
          '**1. Document-Partitioned (Local Secondary Index — LSI):** Each shard indexes ONLY the documents stored on that shard. Writes are fast and local (touch 1 shard), but reads for `color = "red"` must **scatter-gather** across ALL shards in parallel—suffering Chapter 1’s tail latency amplification!',
          '**2. Term-Partitioned (Global Secondary Index — GSI):** The secondary index itself is partitioned by the indexed term (`A–M` colors on Index Shard 1, `N–Z` on Index Shard 2). Now reads for `color = "red"` hit ONLY 1 index shard—but every write must update multiple shards across the network, which is why GSIs in DynamoDB and similar stores are updated **asynchronously (eventually consistent)**.',
        ],
        diagram: {
          title: 'Local (Scatter-Gather) vs. Global Secondary Index',
          caption: 'Click either pattern to compare write cost, read tail latency, and consistency.',
          height: 215,
          nodes: [
            {
              id: 'lsi',
              label: 'Local Secondary Index (LSI)',
              sublabel: 'Fast Writes • Scatter-Gather Reads',
              x: 24,
              y: 55,
              w: 306,
              h: 105,
              tone: 'accent',
              detail: 'Each shard indexes its own local rows. Writing a row updates table + index atomically on 1 node. Querying by secondary key fans out to EVERY shard.',
              failureMode: 'At 100 shards, every secondary-index read suffers 100-way tail latency amplification.',
            },
            {
              id: 'gsi',
              label: 'Global Secondary Index (GSI)',
              sublabel: '1-Shard Reads • Async Cross-Shard Writes',
              x: 550,
              y: 55,
              w: 306,
              h: 105,
              tone: 'emerald',
              detail: 'Index is sharded by the indexed attribute itself. Queries hit 1 index shard cleanly. Writes propagate asynchronously to remote index shards.',
              failureMode: 'Eventual consistency lag between writing a row and seeing it appear in GSI queries (plus extra write-unit cost).',
            },
          ],
          edges: [{ from: 'lsi', to: 'gsi', label: 'Write vs Read Trade-off', dashed: true }],
        },
      },
      {
        id: 'ch7-s4',
        heading: '7.4 Rebalancing Strategies: Fixed, Dynamic & Proportional',
        lead: 'Automatic rebalancing sounds great until a brief GC pause tricks the cluster into moving 10 TB of shards and cascading into a full outage.',
        paragraphs: [
          'Beyond avoiding `hash % N`, production databases pick one of three rebalancing strategies: (1) **Fixed Number of Partitions** (create e.g. 1,000 partitions upfront for 10 nodes; when Node 11 joins, steal ~10 whole partitions from each existing node—simple, but picking too few partitions limits future growth and picking too many adds metadata overhead). (2) **Dynamic Partitioning** (HBase, CockroachDB, TiKV: range partitions automatically split in half when they exceed e.g. 64 MB–10 GB and merge when shrunk—adapts smoothly to any dataset size, though brand-new empty tables need "pre-splitting" so initial writes don’t hammer 1 partition!). (3) **Partitioning Proportionally to Nodes** (Cassandra vnodes: every new node gets a fixed count like 256 random split points, scaling partition count linearly with cluster size).',
          'A hard-won operational lesson from DDIA: **keep a human in the loop (or strict rate-limiting)** on cluster rebalancing! If a node stalls for 20 seconds under heavy load and the cluster automatically declares it dead and starts streaming gigabytes of shard copies across the network, that extra network & disk I/O can push healthy nodes over the cliff into a cascading outage.',
        ],
      },
      {
        id: 'ch7-s5',
        heading: '7.5 Request Routing: Gossip vs. Routing Tier vs. Smart Clients',
        lead: 'Once data moves across 50 shards, every incoming request needs to solve Service Discovery for partitions.',
        paragraphs: [
          'When a client wants `GET user:42`, how does it find which IP currently owns that shard—especially seconds after a failover or rebalance? Systems solve this in three classic ways: (1) **Decentralized Gossip Mesh** (Cassandra, ScyllaDB): connect to any node, which knows the ring via gossip and proxies to the owner. (2) **Dedicated Routing Tier** (MongoDB `mongos`, Vitess `vtgate`): a stateless proxy tier subscribes to partition assignments stored in ZooKeeper/etcd. (3) **Partition-Aware Smart Client** (Kafka, HBase, Redis Cluster): the client library caches the partition map directly and connects straight to the owning shard (handling `MOVED` redirects if stale).',
        ],
        miniLabId: 'request-routing',
      },
    ],
    tradeoffs: [
      {
        option: 'Key-Range Partitioning',
        bestFor: 'Range queries, prefix scans, sorted time-series with composite keys (`sensor_id, ts`)',
        tradeoff: 'Severe hot-spot risk if keys are monotonically increasing (e.g., raw timestamp)',
        examples: 'HBase, Bigtable, TiKV, CockroachDB',
      },
      {
        option: 'Consistent Hashing + Vnodes',
        bestFor: 'Even random key-value distribution; minimal (`~1/N`) migration when scaling nodes',
        tradeoff: 'Range queries must scatter-gather across every partition',
        examples: 'DynamoDB, Cassandra, Redis Cluster, Memcached',
      },
      {
        option: 'Local vs. Global Secondary Indexes',
        bestFor: 'LSI = fast atomic writes; GSI = low-latency 1-shard reads',
        tradeoff: 'LSI pays scatter-gather tail latency on reads; GSI is usually eventually consistent on writes',
        examples: 'DynamoDB LSI vs. GSI, Elasticsearch, MongoDB sharded indexes',
      },
    ],
    drills: [
      {
        id: 'ch7-d1',
        tag: 'Hot Shards & Rebalancing',
        prompt:
          'You partition an analytics events table across 16 shards using `hash(tenant_id) % 16`. One enterprise tenant generates 35% of all platform traffic, pinning Shard #7 at 100% CPU. You double the cluster to 32 shards (`% 32`). What happens?',
        options: [
          'Load on the enterprise tenant splits evenly across all 32 shards',
          'Almost all keys have to be migrated because `% N` changed, AND the enterprise tenant STILL overwhelms a single shard',
          'Consistent hashing automatically splits a single `tenant_id` across multiple shards',
          'Shard #7 drops to 50% CPU immediately',
        ],
        correctIndex: 1,
        explanation:
          'Two traps at once: `% N` remaps most keys when `N` changes, AND hashing never splits a single hot key—you must compound/salt hot keys (e.g., `tenant_id#0..9`) or isolate dedicated shards for whale tenants.',
      },
      {
        id: 'ch7-d2',
        tag: 'Time-Series Key Design',
        prompt:
          'You store IoT readings in a range-partitioned database (Bigtable / HBase). Your primary key is `timestamp`. At 100k writes/sec, only 1 server out of 40 is doing all the work while 39 sit idle. What key redesign fixes this while preserving per-device time-range queries?',
        options: [
          'Use `timestamp` in descending order instead of ascending',
          'Make the composite key `(device_id, timestamp)` (or prefix a hash bucket `bucket_id#timestamp`) so concurrent writes spread across all 40 shards',
          'Add 40 more read replicas',
          'Switch from JSON to Avro',
        ],
        correctIndex: 1,
        explanation:
          'Prefixing with `device_id` spreads current-time writes across all shards while keeping all readings for any single device sorted contiguously by `timestamp` for fast range scans!',
      },
      {
        id: 'ch7-d3',
        tag: 'Global Secondary Index',
        prompt:
          'Your DynamoDB table is partitioned by `order_id`, with a Global Secondary Index (GSI) on `customer_id`. Immediately after inserting an order, a test queries the GSI by `customer_id` and occasionally gets an empty result. Why?',
        options: [
          'DynamoDB silently drops 1% of GSI writes',
          'GSIs live on separate partitions from the base table and are updated asynchronously (eventual consistency) to avoid distributed cross-shard locks on every write',
          'You forgot to enable Bloom filters',
          'Primary-key writes do not trigger GSI updates until compaction runs',
        ],
        correctIndex: 1,
        explanation:
          'Because a GSI’s partition key (`customer_id`) maps to a different shard than `order_id`, updating it synchronously would require expensive cross-shard transactions—so GSIs propagate asynchronously.',
      },
      {
        id: 'ch7-d4',
        tag: 'Dynamic Partitioning Gotcha',
        prompt:
          'You create a brand-new range-partitioned table in HBase/Bigtable (which uses Dynamic Partitioning) and immediately blast 200,000 writes/sec into it during a data migration. Why do 19 of your 20 nodes sit completely idle for the first several minutes?',
        options: [
          'Dynamic Partitioning disables hashing permanently',
          'A brand-new empty table starts with only ONE partition until it grows past the split threshold—so all initial writes slam 1 node unless you **pre-split** key ranges upfront!',
          'Bigtable only uses 1 node per day',
          'Bloom filters block initial inserts',
        ],
        correctIndex: 1,
        explanation:
          'Before data exists, a dynamically range-partitioned DB doesn’t know where the key boundaries belong—so it starts as 1 single partition! Pre-splitting initial ranges solves cold-start hot-spotting.',
      },
      {
        id: 'ch7-d5',
        tag: 'Request Routing',
        prompt:
          'Your company builds services in 6 different languages (Go, Python, Rust, TypeScript, Java, Ruby) that all talk to a 64-shard database. Why might you prefer a **Routing Tier (like Vitess `vtgate` / `mongos`)** over building a Partition-Aware Smart Client in every language?',
        options: [
          'Routing tiers remove the need for TCP sockets',
          'Centralizing partition discovery, ZooKeeper/etcd watches, and connection pooling inside one proxy tier avoids maintaining complex shard-routing SDKs across 6 languages, at the tiny cost of ~0.3ms same-AZ proxy hop',
          'Smart clients cannot talk to sharded databases',
          'Routing tiers guarantee zero replication lag',
        ],
        correctIndex: 1,
        explanation:
          'A routing tier keeps multi-language application clients dead simple while concentrating shard-topology complexity in one well-tested infrastructure layer.',
      },
    ],
  },
  {
    id: 8,
    part: 'Part II: Distributed Data',
    title: 'Transactions',
    ed1Ref: '1st Ed: Ch. 7',
    readTime: '32 min',
    priority: 'Core for Scale',
    tagline:
      'Weak isolation levels buy concurrency—but silently allow Lost Updates and Write Skew, subtle race conditions that only surface in production under high traffic.',
    keywords: ['ACID', 'transactions', 'MVCC', 'snapshot isolation', 'read committed', 'write skew', 'lost update', 'serializable', 'SSI', '2PL', 'SELECT FOR UPDATE'],
    objectives: [
      'Trace Dirty Reads, Non-Repeatable Reads (Read Skew), Lost Updates, and Write Skew step-by-step.',
      'Understand how MVCC (Multi-Version Concurrency Control) gives Snapshot Isolation without readers blocking writers.',
      'Know the exact SQL fixes for Lost Updates and Write Skew—and how 2PL vs. Serializable Snapshot Isolation (SSI) differ at scale.',
    ],
    mentalModel: [
      '**Read Committed** (Postgres default) prevents dirty reads/writes, but STILL allows Read Skew, Lost Updates, and Write Skew.',
      '**Snapshot Isolation / MVCC** (Postgres `REPEATABLE READ`, MySQL InnoDB default) gives each transaction a consistent point-in-time view without readers blocking writers—but STILL allows **Write Skew** when two transactions read overlapping rows and modify DISJOINT rows!',
      '**True Serializability** (Strict 2PL, single-threaded execution like Redis/VoltDB, or optimistic **SSI**) prevents all concurrency anomalies—at the cost of lock contention (2PL) or retry-on-abort overhead (SSI).',
    ],
    scaleTrap:
      'Two concurrent requests run `SELECT balance >= 100` (or `SELECT COUNT(*) WHERE on_call`) under Snapshot Isolation, both see YES, and both insert/update disjoint rows—double-spending funds or leaving zero doctors on call with zero DB errors.',
    simAfterSectionIndex: 1,
    simTitle: 'Interactive Concurrency & Isolation Level Playground',
    simSubtitle:
      'Step two concurrent transactions through Dirty Read, Lost Update, and Write Skew under Read Uncommitted, Read Committed, Snapshot (MVCC), and Serializable (SSI).',
    labExperiments: [
      'Select "Dirty Read" + "Read Uncommitted" to watch Tx B read rolled-back $500 in red; switch to "Read Committed" to see it cleanly prevented.',
      'Select "Lost Update" under "Read Committed" (fails!) vs. "Snapshot (MVCC)" (Postgres detects write-write conflict on the same row and aborts Tx B).',
      'Select "Write Skew (Doctors)" under "Snapshot (MVCC)"—notice BOTH transactions STILL commit because they modified DIFFERENT rows! Now switch to "Serializable (SSI)" to watch SSI catch the stale read premise.',
    ],
    sections: [
      {
        id: 'ch8-s1',
        heading: '8.1 MVCC & Snapshot Isolation: How Readers Never Block Writers',
        lead: 'If you’ve ever wondered how Postgres runs a 10-minute backup while accepting 20,000 writes/sec, the answer is MVCC.',
        paragraphs: [
          'Under **Read Committed**, a long-running backup or balance check can read Account A *before* a $500 transfer commits and Account B *after* the transfer commits—observing $500 missing from thin air (**Read Skew / Non-Repeatable Read**).',
          '**Snapshot Isolation** solves Read Skew using **Multi-Version Concurrency Control (MVCC)**: whenever a row is updated, the database does NOT overwrite the old version immediately; it writes a new version tagged with `created_by = tx_id` and marks the old version `deleted_by = tx_id`. Each transaction gets a monotonic `tx_id` and only sees row versions committed *before* its snapshot began.',
          'The superpower of MVCC: **readers never block writers, and writers never block readers**. (The operational cost: old dead tuples accumulate and must be cleaned up by background `VACUUM` in Postgres—why long-running idle-in-transaction queries can bloat a production DB!)',
        ],
        codeBlock: {
          lang: 'sql',
          title: 'Fixing Lost Updates & Write Skew in Real Production PostgreSQL',
          code: `-- 1. Fix Lost Update with Atomic SQL (best for counters/balances):
UPDATE articles SET views = views + 1 WHERE id = 42;

-- 2. Fix Write Skew (On-Call Doctors) under Read Committed / Snapshot
--    by locking the read rows explicitly with FOR UPDATE:
BEGIN;
SELECT id FROM doctors WHERE on_call = true FOR UPDATE;
-- If count >= 2, safe to update your row; concurrent tx BLOCKS until COMMIT!
UPDATE doctors SET on_call = false WHERE id = 'alice';
COMMIT;

-- 3. Or run the transaction at SERIALIZABLE (SSI) and retry on SQLSTATE 40001!`,
        },
      },
      {
        id: 'ch8-s2',
        heading: '8.2 Write Skew & Phantoms: Why Snapshot Isolation Is Not Enough',
        lead: 'MVCC catches two transactions modifying the SAME row—it misses two transactions modifying DIFFERENT rows based on a shared premise.',
        paragraphs: [
          'Every Write Skew bug follows the exact same 3-step blueprint: (1) A `SELECT` checks a precondition across a set of rows (e.g., "are at least 2 doctors on call?", "is this meeting room free from 2–3pm?", "is username `alice` unclaimed?", "does sum of user’s accounts ≥ $100?"). (2) Application code makes a decision based on that query. (3) The transaction inserts or updates a row that changes the result of Step 1.',
          'When two concurrent transactions do this simultaneously and touch **different rows** (Alice updates Alice’s row; Bob updates Bob’s row), MVCC sees zero write-write collision and commits BOTH—breaking your invariant! When Step 3 *inserts* a brand-new row that didn’t exist during Step 1 (like double-booking a conference room), there isn’t even an existing row to `SELECT FOR UPDATE`—this is called a **Phantom**.',
          'How do senior engineers fix Phantoms and Write Skew? Either: (a) enforce a database `UNIQUE` constraint (or Postgres Exclusion Constraint for time ranges), (b) materialize a parent lock row (`SELECT * FROM rooms WHERE id = 7 FOR UPDATE`), or (c) use `SERIALIZABLE` isolation.',
        ],
        checkpoint: {
          question: 'Why does `SELECT * FROM bookings WHERE room_id = 7 AND start < t2 AND end > t1 FOR UPDATE` FAIL to prevent double-booking if the room currently has ZERO bookings?',
          answer:
            'Because `FOR UPDATE` only locks rows that already exist! When the query returns 0 rows, nothing gets locked, so two concurrent transactions both insert overlapping bookings (a Phantom). Fix it by locking the parent `rooms` row (`WHERE id = 7 FOR UPDATE`) or using a Postgres `EXCLUDE USING gist` constraint.',
        },
      },
      {
        id: 'ch8-s3',
        heading: '8.3 Three Ways Databases Implement True Serializability',
        lead: 'Serializability guarantees the result is identical to running transactions one-by-one—achieved via Single-Threaded execution, 2PL, or SSI.',
        paragraphs: [
          '**1. Literal Single-Threaded Execution (Redis, VoltDB, Datomic):** Run every transaction sequentially on 1 CPU core with all data in RAM! Zero lock overhead, blazingly fast—as long as every transaction is tiny (microseconds, stored procedures, no interactive network stalls).',
          '**2. Two-Phase Locking (2PL — Pessimistic):** Readers acquire shared locks, writers acquire exclusive locks, and writers block readers AND readers block writers. Reliable, but terrible tail latency and deadlocks under high contention.',
          '**3. Serializable Snapshot Isolation (SSI — Optimistic, used in Postgres & CockroachDB):** Runs on fast non-blocking MVCC snapshots while tracking SIREAD predicate locks in the background. When a transaction commits, if its read premise was invalidated by a concurrent commit, the DB aborts it with `SQLSTATE 40001`—and your app simply retries! Great performance when conflicts are rare.',
        ],
        callout: {
          kind: 'warning',
          title: 'Beware of SQL Standard Isolation Naming!',
          body: 'PostgreSQL’s `REPEATABLE READ` is actually Snapshot Isolation (prevents phantom reads, allows write skew). MySQL InnoDB’s `REPEATABLE READ` uses MVCC for plain `SELECT`s and gap locks for locking reads. Always verify what your specific database engine actually guarantees rather than trusting the 1992 SQL label.',
        },
      },
      {
        id: 'ch8-s4',
        heading: '8.4 Atomic Ops, Compare-and-Set & Preventing Lost Updates Without Heavy Locks',
        lead: 'You don’t always need `SERIALIZABLE` to stop Lost Updates—databases give you lightweight single-row atomic primitives.',
        paragraphs: [
          'Before cranking up isolation levels globally, check if your race condition is really a single-row **Lost Update** (`SELECT` → compute in app → `UPDATE`). Three lightweight patterns kill Lost Updates with minimal overhead: (1) **Atomic SQL Updates** (`UPDATE counters SET n = n + 1 WHERE id = $1`—the engine takes a brief exclusive row lock internally). (2) **Compare-and-Set (Optimistic Concurrency Control)**: `UPDATE docs SET content = $new, version = version + 1 WHERE id = $id AND version = $expected_ver`—if `rows_affected == 0`, someone beat you to it, so re-read and retry! (3) **Explicit `SELECT ... FOR UPDATE`** when multi-step business logic must run inside the transaction.',
          'Watch out for a subtle **Compare-and-Set trap**: if your `WHERE` clause reads from an *old snapshot* (under Snapshot Isolation) rather than the latest committed row, CAS can behave unexpectedly—always verify how your DB evaluates `UPDATE ... WHERE` (Postgres re-evaluates `WHERE` against the latest committed tuple under Read Committed, and aborts with a serialization error under Repeatable Read!).',
        ],
      },
      {
        id: 'ch8-s5',
        heading: '8.5 Predicate Locks, Index-Range Gap Locks & Postgres SSI `SIREAD` Internals',
        lead: 'How does a database lock rows that DO NOT EXIST YET? The secret is index-range gap locks (2PL) or non-blocking `SIREAD` tags (SSI).',
        paragraphs: [
          'Because true **Predicate Locks** (evaluating arbitrary `WHERE` expressions against every incoming write) are too slow, pessimistic 2PL databases like MySQL InnoDB approximate them with **Index-Range Locks (Gap Locks)**: locking the gap between adjacent keys in a B-Tree index (or the entire table if no matching index exists!). That stops Phantoms cleanly, though overly coarse gap locks can block unrelated inserts nearby.',
          '**Serializable Snapshot Isolation (SSI)** in PostgreSQL and CockroachDB takes a completely different, non-blocking approach: transactions read freely from MVCC snapshots while the engine attaches lightweight **`SIREAD` predicate locks** to scanned index pages/tuples. When a transaction commits, SSI checks two conditions: (1) did a write happen *after* my snapshot that changed my read premise? or (2) did a concurrent transaction overwrite something I read? Only when a dangerous rw-dependency cycle forms does SSI abort one transaction (`SQLSTATE 40001`)—delivering near-Snapshot-Isolation throughput with true Serializability!',
        ],
        miniLabId: 'gap-locks',
      },
      {
        id: 'ch8-s6',
        heading: '8.6 Distributed XA Transactions & Why Microservices Avoid Them',
        lead: 'Trying to span one synchronous ACID transaction across Postgres + Kafka + Payment Service via XA/2PC tightly couples uptime and locks.',
        paragraphs: [
          'Traditional enterprise **XA Transactions** wrap heterogeneous systems (e.g., an Oracle DB and an ActiveMQ broker) in a cross-system Two-Phase Commit. At cloud scale, XA has painful flaws: the coordinator becomes a stateful single point of failure, crashed in-doubt transactions hold database row locks indefinitely (blocking unrelated requests!), and every participant’s availability multiplies together (`0.999^5 = 0.995`). Modern distributed systems replace cross-service XA with **Transactional Outbox + Idempotent Consumers** (Ch. 13) or **Sagas** (Ch. 10).',
        ],
      },
    ],
    tradeoffs: [
      {
        option: 'Read Committed (Default in Postgres)',
        bestFor: 'High-throughput general OLTP where single-row atomic ops suffice',
        tradeoff: 'Vulnerable to read skew, lost updates, and write skew unless guarded explicitly',
        examples: 'PostgreSQL default, Oracle, SQL Server',
      },
      {
        option: 'Snapshot Isolation (MVCC)',
        bestFor: 'Consistent analytical reads/backups alongside concurrent writes without reader locks',
        tradeoff: 'Still allows Write Skew & Phantoms unless guarded with `FOR UPDATE` or unique constraints',
        examples: 'PostgreSQL `REPEATABLE READ`, MySQL InnoDB default',
      },
      {
        option: 'Serializable (SSI / 2PL)',
        bestFor: 'Financial ledgers, double-booking prevention, strict multi-row invariants',
        tradeoff: '2PL suffers lock contention/deadlocks; SSI requires application retry logic on `40001` aborts',
        examples: 'CockroachDB default, Postgres `SERIALIZABLE` (SSI), Spanner',
      },
    ],
    drills: [
      {
        id: 'ch8-d1',
        tag: 'Write Skew',
        prompt:
          'At least 1 doctor must remain on call. Alice and Bob are both on call. Under Snapshot Isolation (MVCC), both click "Go off call" simultaneously: each runs `SELECT COUNT(*) WHERE on_call=true` (sees 2), then updates their own row (`WHERE id = alice` and `WHERE id = bob`) to `false` and commits. What happens?',
        options: [
          'Snapshot Isolation detects the conflict and aborts Bob’s transaction',
          'Both transactions commit, leaving 0 doctors on call (Write Skew)',
          'The database deadlocks and rolls back both transactions',
          'Alice’s update overwrites Bob’s row (Lost Update)',
        ],
        correctIndex: 1,
        explanation:
          'Classic Write Skew: both transactions read the same premise (`COUNT = 2`) and modified DISJOINT rows, so MVCC sees no write-write conflict. Fix with `SELECT ... FOR UPDATE` or `SERIALIZABLE`.',
      },
      {
        id: 'ch8-d2',
        tag: 'MVCC & Postgres Ops',
        prompt:
          'A junior engineer opens an interactive SQL transaction (`BEGIN; SELECT ...;`) in Postgres to inspect data and forgets to commit/close their laptop for 18 hours while production runs 10,000 updates/sec. Why does disk usage spike and query latency degrade?',
        options: [
          'The `SELECT` took an exclusive table lock blocking all writes',
          'Under MVCC, `VACUUM` cannot reclaim any row versions deleted after that open transaction’s snapshot began—causing massive table and index bloat',
          'PostgreSQL switched automatically to Read Uncommitted',
          'Open transactions disable B-Tree indexes',
        ],
        correctIndex: 1,
        explanation:
          'Because MVCC must keep old row versions alive for any active snapshot that might still read them, one forgotten `idle in transaction` session blocks `VACUUM` cleanup across the whole database! Always set `idle_in_transaction_session_timeout`.',
      },
      {
        id: 'ch8-d3',
        tag: 'SSI Production Engineering',
        prompt:
          'You upgrade a critical financial transfer endpoint in PostgreSQL to `SET TRANSACTION ISOLATION LEVEL SERIALIZABLE` (SSI). Under burst load, 3% of transactions fail with `ERROR: could not serialize access due to read/write dependencies (SQLSTATE 40001)`. Is this a bug in Postgres?',
        options: [
          'Yes—Postgres SSI is broken and corrupting data',
          'No—SSI is optimistic and intentionally aborts conflicting transactions to preserve serializability; your application must catch `40001` and safely retry the idempotent transaction',
          'Yes—you must switch to Read Uncommitted to eliminate errors',
          'No—just ignore the error and return HTTP 200',
        ],
        correctIndex: 1,
        explanation:
          'Optimistic SSI trades blocking locks for occasional serialization aborts (`40001`). Wrapping SSI transactions in a small retry loop with jitter is standard production practice.',
      },
      {
        id: 'ch8-d4',
        tag: 'Optimistic Concurrency (CAS)',
        prompt:
          'Two users open the same wiki document (`version = 5`), edit it in their browsers for 3 minutes, and click Save. Why is a **Compare-and-Set (`UPDATE docs SET body=$1, version=6 WHERE id=$2 AND version=5`)** vastly superior to holding a database `SELECT FOR UPDATE` lock while the user types?',
        options: [
          'Postgres forbids `SELECT FOR UPDATE` on text columns',
          'Holding a DB row lock across human think-time (3 minutes!) exhausts DB connections and blocks everyone else—whereas CAS holds locks for <1ms and cleanly detects stale overwrites via `rows_affected == 0`',
          'CAS bypasses ACID durability',
          'CAS automatically merges conflicting paragraphs without user input',
        ],
        correctIndex: 1,
        explanation:
          'Never hold database transactions/locks open across user think-time or external HTTP calls. Versioned Compare-and-Set prevents Lost Updates with zero long-lived locks.',
      },
      {
        id: 'ch8-d5',
        tag: 'Index-Range Gap Locks',
        prompt:
          'In MySQL InnoDB (`REPEATABLE READ`), a developer runs `SELECT * FROM bookings WHERE room_id = 7 FOR UPDATE` on a table that has NO index on `room_id`. Suddenly ALL inserts into EVERY room (`room_id = 1..500`) hang! Why?',
        options: [
          'InnoDB fell back to Read Uncommitted',
          'Without an index on `room_id` to attach a narrow Index-Range Gap Lock, InnoDB scans the primary B-Tree and locks EVERY row and gap across the entire table!',
          'InnoDB only supports 1 room at a time',
          'MVCC snapshots block all concurrent inserts',
        ],
        correctIndex: 1,
        explanation:
          'Index-Range (Gap) Locks require an index on the `WHERE` column to stay narrow. Missing an index escalates a narrow gap lock into a full-table lock!',
      },
    ],
  },
  {
    id: 9,
    part: 'Part II: Distributed Data',
    title: 'The Trouble with Distributed Systems',
    ed1Ref: '1st Ed: Ch. 8',
    readTime: '27 min',
    priority: 'Core for Scale',
    tagline:
      'In distributed systems, networks drop packets silently, NTP clocks jump backward, and GC pauses freeze processes mid-flight—never trust timeouts or wall clocks for correctness.',
    keywords: ['partial failure', 'GC pause', 'fencing token', 'NTP', 'monotonic clock', 'unbounded delay', 'lease', 'distributed lock', 'Redlock'],
    objectives: [
      'Embrace partial failure: why a timeout NEVER tells you whether a remote write succeeded or failed.',
      'Distinguish Time-of-Day clocks (NTP, unsafe for ordering) from Monotonic clocks (safe for local elapsed durations).',
      'Explain why distributed locks fail under GC pauses without storage-enforced monotonic Fencing Tokens.',
    ],
    mentalModel: [
      'A network timeout is completely ambiguous: (1) request lost before server, (2) server is slow/processing, or (3) server succeeded and the ACK packet was lost. Therefore retries MUST be idempotent.',
      'Time-of-day clocks (`Date.now()`, `System.currentTimeMillis()`) sync via NTP and can jump backward or drift by tens of milliseconds across machines. Use **Monotonic clocks** (`performance.now()`, `time.Since()`) for timeouts, and logical clocks / consensus for ordering.',
      'Any process can freeze for seconds at ANY line of code (JVM/Go Stop-the-World GC pause, VM live migration, disk swap stall). Distributed locks without **Fencing Tokens** verified by the storage layer are unsafe for correctness!',
    ],
    scaleTrap:
      'Using Redis Redlock or an etcd lease WITHOUT fencing tokens: Client 1 grabs the lock, freezes in a 15-second GC pause, loses its lease, Client 2 grabs the lock and writes safely, then Client 1 wakes up and silently overwrites Client 2’s data.',
    simAfterSectionIndex: 1,
    simTitle: 'GC Pause, Expired Lease & Fencing Token Simulator',
    simSubtitle:
      'Step through DDIA’s most famous distributed-systems failure and toggle Fencing Tokens ON/OFF on the storage server to see how zombie writes are stopped.',
    labExperiments: [
      'Set Fencing Tokens OFF, click Reset, and step 1 → 5. Watch Client 1 freeze in GC, lose its lease, wake up, and silently corrupt `valid_batch_B`!',
      'Now toggle Fencing Tokens ON at Step 5. Notice how the Storage Server checks `token 33 < highest_seen 34` and deterministically rejects the zombie write!',
      'Think about your own services: if a worker acquires a lock in Redis to prevent duplicate charges or file overwrites, does the downstream DB/Stripe check a fencing token or idempotency key?',
    ],
    sections: [
      {
        id: 'ch9-s1',
        heading: '9.1 Partial Failures & The Ambiguity of Timeouts',
        lead: 'Single-machine code is deterministic (works or crashes cleanly). Distributed networks fail in gray, partial ways.',
        paragraphs: [
          'When Service A sends an HTTP/gRPC request to Service B and gets no reply after 2 seconds, Service A faces an irreducible wall of ignorance: did the request drop in a router switch? Is Service B still executing it? Or did Service B commit the transaction and the response got dropped on the way back?',
          'In an **asynchronous packet network** (Ethernet + IP, which powers every cloud data center), there is NO upper bound on packet delivery delay. Choosing a timeout is always a nasty trade-off: too short causes false-positive failovers and duplicate work during brief congestion; too long makes users wait forever when a node genuinely died.',
          'The engineering takeaway: never rely on "the timeout fired so the write didn’t happen." Design every mutating RPC to carry a client-generated **idempotency key** so retrying an ambiguous timeout is always safe.',
        ],
        diagram: {
          title: 'Why You Cannot Distinguish 4 Distinct Failure States on a Timeout',
          caption: 'Click any failure point—from Client A’s perspective, ALL FOUR look 100% identical (silence until timeout).',
          height: 220,
          nodes: [
            {
              id: 'f1',
              label: '1. Request Dropped',
              sublabel: 'Lost in switch/NIC',
              x: 18,
              y: 72,
              w: 192,
              h: 72,
              tone: 'amber',
              detail: 'Packet never reached Server B. Safe to retry—nothing was mutated.',
            },
            {
              id: 'f2',
              label: '2. Server Queued / GC',
              sublabel: 'Still running slowly',
              x: 236,
              y: 72,
              w: 192,
              h: 72,
              tone: 'coral',
              detail: 'Server B is alive but stalled in GC or lock wait. It WILL execute the request 3 seconds later!',
              failureMode: 'Blind retry causes duplicate execution if the endpoint is not idempotent.',
            },
            {
              id: 'f3',
              label: '3. Server Crashed',
              sublabel: 'Mid-processing',
              x: 454,
              y: 72,
              w: 192,
              h: 72,
              tone: 'coral',
              detail: 'Server B died right before or right after committing to disk—outcome unknown without querying state.',
            },
            {
              id: 'f4',
              label: '4. Response Lost',
              sublabel: 'Commit SUCCEEDED!',
              x: 672,
              y: 72,
              w: 190,
              h: 72,
              tone: 'emerald',
              detail: 'Server B committed the charge/write cleanly, but the HTTP 200 ACK got dropped on the return path!',
              failureMode: 'Retrying without an idempotency key double-charges the customer.',
            },
          ],
          edges: [
            { from: 'f1', to: 'f2', dashed: true },
            { from: 'f2', to: 'f3', dashed: true },
            { from: 'f3', to: 'f4', dashed: true },
          ],
        },
      },
      {
        id: 'ch9-s2',
        heading: '9.2 Unreliable Clocks & Process Pauses',
        lead: 'Two servers synchronized by NTP can still disagree by 50–200ms—enough for thousands of events to be misordered.',
        paragraphs: [
          'Every machine has two different clocks: (1) a **Time-of-Day clock** (wall clock, adjusted by NTP) that can jump forward or *backward* whenever NTP corrects drift—meaning measuring `end - start` with a wall clock can literally return a negative duration! (2) a **Monotonic clock** that only ever ticks forward at a steady local rate—perfect for measuring timeouts and request durations on one machine, but meaningless to compare across two machines.',
          'Even Google’s **Spanner TrueTime** (atomic clocks + GPS receivers in every data center) doesn’t claim exact global time—it returns a confidence interval `[earliest, latest]` (typically ±7ms) and deliberately *waits out the uncertainty* before committing so causally ordered transactions get strictly increasing timestamps!',
          'On top of clock skew, **Process Pauses** (Stop-the-World GC, VM live migration, OS preemption, disk I/O swap) can freeze any thread at any instruction for seconds. Checking `if (now < leaseExpiresAt)` on line 10 does NOT guarantee the lease is still valid on line 11—which is why locks need **Fencing Tokens** checked by the destination storage service.',
        ],
        codeBlock: {
          lang: 'sql',
          title: 'Enforcing a Fencing Token Directly in SQL Storage',
          code: `-- Storage server rejects any zombie write whose fencing token <= last seen!
UPDATE jobs
SET payload = $1,
    fencing_token = $2
WHERE job_id = $3
  AND fencing_token < $2;  -- Atomic guard! Returns 0 rows if token is stale!`,
        },
        checkpoint: {
          question: 'When IS a distributed lock WITHOUT fencing tokens (like basic Redis `SET NX EX`) actually fine to use?',
          answer:
            'When you only need it for **efficiency** (e.g., avoiding running the same expensive cache-warming email/job twice most of the time), NOT for **correctness** (where a rare duplicate execution would corrupt financial data or overwrite files).',
        },
      },
      {
        id: 'ch9-s3',
        heading: '9.3 Knowledge, Truth & Majority Quorums',
        lead: 'In distributed systems, truth is defined by the majority—a node can never trust its own opinion of whether it is still the leader.',
        paragraphs: [
          'A single node cannot tell the difference between "everyone else died" and "my own network cable got cut." That is why distributed algorithms never rely on one node’s self-assessment: they rely on a **Quorum** (strict majority of nodes). If a node loses contact with a majority, it must stop acting as leader—leading directly into Chapter 10 (Consensus).',
        ],
      },
      {
        id: 'ch9-s4',
        heading: '9.4 System Models (Sync, Partially Sync, Async) & Safety vs. Liveness',
        lead: 'Before designing or trusting any distributed protocol, ask: what timing assumptions does it make, and what fails when those break?',
        paragraphs: [
          'Distributed systems theory formalizes reality into three timing models: (1) **Synchronous Model** (bounded network delay, bounded GC pause, bounded clock drift—unrealistic on real cloud networks!). (2) **Partially Synchronous Model** (the system behaves synchronously *most* of the time, with occasional unbounded pauses/partitions—this is the real-world model Raft and Paxos assume!). (3) **Asynchronous Model** (zero timing guarantees, not even a clock).',
          'Equally vital is distinguishing **Safety** ("nothing bad EVER happens"—e.g., two nodes are never both committed leaders with conflicting logs, no corrupted writes) from **Liveness** ("something good EVENTUALLY happens"—e.g., the cluster eventually elects a leader and responds to writes). Good consensus algorithms guarantee **Safety ALWAYS** (even during unbounded network chaos!) and **Liveness** once the network stabilizes.',
        ],
        checkpoint: {
          question: 'During a 3-minute total network storm where all packets drop, what MUST Raft preserve—Safety or Liveness?',
          answer:
            '**Safety**! Raft refuses to commit conflicting writes on isolated minority nodes (temporarily sacrificing Liveness/availability) so data is NEVER corrupted; Liveness automatically resumes the moment a majority can communicate again.',
        },
      },
      {
        id: 'ch9-s5',
        heading: '9.5 Byzantine Faults vs. Crash-Recovery & Leap-Second Traps',
        lead: 'Why enterprise databases assume Crash-Recovery rather than Byzantine traitors—and how one extra second in UTC broke half the internet.',
        paragraphs: [
          'Most internal datacenters assume the **Crash-Recovery Fault Model**: nodes may crash, freeze, or reboot, but they do not *maliciously lie* or forge fake messages. When untrusted actors *can* lie or send contradictory messages to different peers (blockchains, aerospace avionics with radiation bit-flips), you enter **Byzantine Fault Tolerance (BFT)**—requiring `3f + 1` nodes (instead of `2f + 1`) and cryptographic signatures. Inside your own controlled VPC, BFT is almost always massive overkill; protect against accidental hardware corruption with CRC checksums and against human/attacker tampering with TLS + auth.',
          'One final real-world clock horror story: **Leap Seconds** (an occasional 61-second minute `23:59:60` inserted into UTC) have repeatedly crashed Linux kernels, Cassandra, and Cloudflare DNS when software subtracted wall clocks! Cloud providers like Google and AWS now **smear** leap seconds smoothly across 24 hours so wall clocks never step backward—yet another reason never to rely on wall clocks for ordering or elapsed timeouts.',
        ],
      },
    ],
    tradeoffs: [
      {
        option: 'Time-of-Day Clock (Wall Clock / NTP)',
        bestFor: 'Human-readable timestamps, approximate log correlation',
        tradeoff: 'Can jump backward on NTP sync; unsafe for ordering concurrent writes across nodes',
        examples: '`System.currentTimeMillis()`, `Date.now()`',
      },
      {
        option: 'Monotonic Clock',
        bestFor: 'Measuring elapsed time, timeouts, lease durations on a single machine',
        tradeoff: 'Meaningless to compare across two different machines',
        examples: '`System.nanoTime()`, `performance.now()`, Go `time.Since()`',
      },
      {
        option: 'Lock Service + Fencing Tokens',
        bestFor: 'Correctness-critical exclusive access preventing zombie-write corruption',
        tradeoff: 'Destination storage server MUST actively validate and reject stale tokens',
        examples: 'ZooKeeper `zxid`, etcd `revision`, Chubby sequencer',
      },
    ],
    drills: [
      {
        id: 'ch9-d1',
        tag: 'Fencing Tokens',
        prompt:
          'Client A acquires a 10-second distributed lock in Redis to write a billing batch to storage. Immediately after checking that 9 seconds remain on the lock, Client A hits a 14-second GC pause. Meanwhile Client B acquires the lock and writes its batch. Client A unfreezes and sends its write. What stops Client A from corrupting Client B’s data?',
        options: [
          'Having Client A check its local clock again right before sending the HTTP request',
          'Increasing the lock TTL from 10 seconds to 30 seconds',
          'A monotonically increasing fencing token issued by the lock service and verified/rejected by the storage server',
          'Using NTP to synchronize clocks between Client A and Client B',
        ],
        correctIndex: 2,
        explanation:
          'A pause can occur even in the network after the packet leaves Client A. Only a monotonic fencing token checked atomically by the destination storage service rejects zombie writes.',
      },
      {
        id: 'ch9-d2',
        tag: 'Clocks in Production',
        prompt:
          'Your Go/Node service measures downstream RPC latency via `const ms = Date.now() - startTime`. Occasionally your Prometheus histogram records negative latencies (`-42ms`) and your lease-expiry timer fires prematurely. What caused this?',
        options: [
          'CPU cores ran out of order',
          '`Date.now()` reads the wall clock, which jumped backward during an NTP clock adjustment; use a monotonic clock (`performance.now()` / `process.hrtime.bigint()`) for durations',
          'Garbage collection rewound the variable',
          'TCP timestamps overflowed',
        ],
        correctIndex: 1,
        explanation:
          'Wall clocks step forward or backward when NTP corrects skew. Always use monotonic clocks (`performance.now()`, `time.Monotonic`, `System.nanoTime()`) to measure elapsed intervals.',
      },
      {
        id: 'ch9-d3',
        tag: 'Ambiguous Timeouts',
        prompt:
          'Your checkout service calls a payment gateway (`POST /charges`) and receives a `504 Gateway Timeout` after 10 seconds. What MUST your checkout service assume?',
        options: [
          'The charge definitely failed, so show an error without checking',
          'The outcome is unknown (it may have succeeded!), so retry ONLY with the exact same `Idempotency-Key` or query the gateway’s status endpoint first',
          'The charge definitely succeeded, so mark the order paid',
          'Generate a brand-new charge ID and retry immediately',
        ],
        correctIndex: 1,
        explanation:
          'A timeout never reveals whether the remote server committed before the timeout. Reusing the exact same `Idempotency-Key` ensures retries converge safely without double-charging.',
      },
      {
        id: 'ch9-d4',
        tag: 'Safety vs. Liveness',
        prompt:
          'A distributed lock service guarantees that two clients will NEVER hold the same active fencing token simultaneously, even during severe network partitions, though clients may have to wait during a netsplit. Which property is guaranteed unconditionally?',
        options: [
          'Liveness (availability at all times)',
          'Safety (nothing bad/corrupt ever happens, even when network timing breaks down)',
          'Byzantine fault tolerance',
          'Zero-latency linearizability',
        ],
        correctIndex: 1,
        explanation:
          'Preventing dual-leadership / conflicting commits is a **Safety** property ("nothing bad ever happens"). Making progress / replying to clients is a **Liveness** property.',
      },
      {
        id: 'ch9-d5',
        tag: 'Fault Models',
        prompt:
          'Your company runs an internal 5-node CockroachDB/etcd cluster inside a private VPC behind mTLS. A vendor pitches replacing Raft with a Byzantine Fault Tolerant (BFT) protocol to "prevent bugs." Why does DDIA advise against BFT for standard datacenter databases?',
        options: [
          'BFT only works on single-core machines',
          'BFT protects against malicious/lying nodes at steep complexity and `3f+1` quorum cost, yet it does NOT stop ordinary software bugs deployed uniformly to every node—Crash-Recovery + TLS + checksums is far more practical inside a trusted org',
          'Raft already tolerates arbitrary Byzantine traitors',
          'BFT forbids storing data on SSDs',
        ],
        correctIndex: 1,
        explanation:
          'If a software bug ships to all nodes, BFT can’t save you anyway. In controlled datacenters, Crash-Recovery consensus + checksums + mTLS gives optimal simplicity and performance.',
      },
    ],
  },
  {
    id: 10,
    part: 'Part II: Distributed Data',
    title: 'Consistency and Consensus',
    ed1Ref: '1st Ed: Ch. 9',
    readTime: '34 min',
    priority: 'Core for Scale',
    tagline:
      'Linearizability makes a distributed system behave like a single copy of data—and Consensus (Raft/Paxos) is the mathematical machinery that makes leader election and metadata stores safe.',
    keywords: ['linearizability', 'CAP', 'consensus', 'Raft', 'Paxos', 'quorum', '2PC', 'total order broadcast', 'etcd', 'ZooKeeper', 'Spanner'],
    objectives: [
      'Clearly distinguish Linearizability (recency on a single object) from Serializability (multi-object transaction isolation).',
      'Understand the CAP theorem practically (Partitions happen → choose Linearizability vs. Availability during a netsplit) and PACELC (Latency vs. Consistency even when healthy!).',
      'Trace how Raft uses Terms, Leader Election, and Majority Quorums (`⌊N/2⌋ + 1`) to guarantee safety across crashes and network partitions.',
    ],
    mentalModel: [
      '**Linearizability** (strong/atomic consistency) is a recency guarantee: once a write finishes, EVERY subsequent read anywhere must return that value or newer. Do not confuse it with **Serializability** (transactions appear to run in some serial order—which doesn’t require real-time recency unless combined as **Strict Serializability**!).',
      'CAP in production: network partitions ARE unavoidable, so during a netsplit a minority partition must either refuse requests (CP / Linearizable) or accept writes and diverge (AP / Eventual). Even WITHOUT partitions, PACELC reminds us that strong consistency costs extra network RTT latency.',
      '**Raft / Paxos** solve Consensus via strict majority quorums (`≥ 3 of 5`) and monotonic Term/Epoch numbers—powering `etcd` (Kubernetes), ZooKeeper, CockroachDB, and Spanner.',
    ],
    scaleTrap:
      'Deploying a 2-node or 4-node Raft cluster across 2 data centers: a single network cut splits nodes 1|1 or 2|2—NEITHER side has a strict majority, halting the entire cluster!',
    simAfterSectionIndex: 1,
    simTitle: 'Interactive 5-Node Raft Consensus & Network Partition Lab',
    simSubtitle:
      'Kill nodes, split the cluster into a `[2 | 3]` netsplit, try writing to both sides, elect a new leader on the majority side, and heal the partition to observe safe log convergence.',
    labExperiments: [
      'Click "Trigger Netsplit [1,2 | 3,4,5]", then try "Write to Minority A (N1)"—observe that old Leader N1 CANNOT commit because it only sees 2/5 nodes (< quorum of 3)!',
      'Now click "Elect Leader on Majority B" (N3 wins Term 2 with 3/5 votes!) and click "Write to Majority B"—watch `x=2` commit safely on {N3, N4, N5}.',
      'Click "Heal Network Partition"—watch stale Leader N1 step down to Follower, adopt Term 2, and sync `x=2` with zero split-brain!',
    ],
    sections: [
      {
        id: 'ch10-s1',
        heading: '10.1 Linearizability vs. Serializability vs. Causal Consistency',
        lead: 'Two of the most confused words in system design—and knowing the difference makes you sound like a Staff Engineer.',
        paragraphs: [
          '**Linearizability** is about ONE object’s real-time recency: imagine there is only a single copy of the data, and every operation takes effect atomically at some instant between when the client sent it and when it received the reply. Where do you actually need linearizability? Leader election locks, unique username/email registration, and inventory/account checks where stale reads cause real harm.',
          '**Serializability** is about MULTI-object transactions (Ch. 8): it guarantees that concurrent transactions behave as if executed in *some* serial order—but that order doesn’t have to match wall-clock real time. Combine BOTH and you get **Strict Serializability (External Consistency)**—what Google Spanner and CockroachDB aim for.',
          'Linearizability is expensive (at least one cross-node quorum RTT on writes/reads, and unavailability on the minority side of a partition). That’s why many systems settle for **Causal Consistency**—the strongest consistency model that remains available under network partitions! Causal consistency preserves cause-and-effect order (if B happened because of A, everyone sees A before B) without forcing a single global order on unrelated events.',
        ],
        diagram: {
          title: 'Consistency Spectrum (Strongest → Weakest)',
          caption: 'Click any consistency level to see its latency cost, partition behavior, and typical use cases.',
          height: 215,
          nodes: [
            {
              id: 'strict',
              label: 'Strict Serializability',
              sublabel: 'Serial + Linearizable',
              x: 18,
              y: 68,
              w: 192,
              h: 76,
              tone: 'violet',
              detail: 'Transactions run in a serial order that ALSO respects real-time ordering. Gold standard for global financial ledgers.',
              failureMode: 'Requires consensus + synchronized clocks (TrueTime) or cross-region RTTs; minority side stalls during netsplit.',
            },
            {
              id: 'lin',
              label: 'Linearizability',
              sublabel: 'Single-Copy Illusion',
              x: 236,
              y: 68,
              w: 192,
              h: 76,
              tone: 'accent',
              detail: 'Once a write completes, all subsequent reads see it. Essential for distributed locks, leader election, and metadata stores (etcd/ZK).',
              failureMode: 'Minority partition becomes unavailable during a netsplit (CP in CAP).',
            },
            {
              id: 'causal',
              label: 'Causal Consistency',
              sublabel: 'Cause Before Effect',
              x: 454,
              y: 68,
              w: 192,
              h: 76,
              tone: 'emerald',
              detail: 'Strongest model that stays available during partitions! Concurrent unrelated events may be seen in different orders, but causal chains stay intact.',
              failureMode: 'Requires passing causality metadata (Lamport/vector clocks or version tokens) across requests.',
            },
            {
              id: 'eventual',
              label: 'Eventual Consistency',
              sublabel: 'Converges Eventually',
              x: 672,
              y: 68,
              w: 190,
              h: 76,
              tone: 'amber',
              detail: 'Ultra-low latency and high availability across regions (DNS, caches, async replicas). Replicas converge if writes stop.',
              failureMode: 'Stale reads, read-your-writes bugs, and silent conflict resolution edge cases.',
            },
          ],
          edges: [
            { from: 'strict', to: 'lin' },
            { from: 'lin', to: 'causal' },
            { from: 'causal', to: 'eventual' },
          ],
        },
      },
      {
        id: 'ch10-s2',
        heading: '10.2 How Consensus (Raft) Works Under the Hood',
        lead: 'Total Order Broadcast, Linearizable Compare-and-Set, and Consensus are all mathematically equivalent—and Raft makes them understandable.',
        paragraphs: [
          'Why do Kubernetes (`etcd`), Kafka (KRaft), CockroachDB, and TiKV all embed **Raft**? Because Raft solves **Fault-Tolerant Consensus**: getting `N` nodes to agree on an identical, immutable ordered log of commands even when up to `⌊(N-1)/2⌋` nodes crash or get cut off by the network.',
          'Raft decomposes consensus into three clean rules: (1) **Leader Election & Terms**: time is divided into monotonically increasing `Terms`. If followers stop receiving leader heartbeats, a candidate increments its Term and asks for votes; it needs a strict majority (`≥ 3` of `5`) to become Leader. (2) **Log Replication**: clients send writes to the Leader, which appends to its log and replicates via `AppendEntries`; an entry is **committed** ONLY once a strict majority has persisted it. (3) **Safety Rule**: a candidate can only win an election if its log is at least as up-to-date as a majority of nodes—guaranteeing no committed entry is ever lost!',
          'This is why Raft clusters ALWAYS use an **odd number of nodes (3 or 5)**: a 4-node cluster still needs 3 for a majority, so it tolerates only 1 failure—the exact same fault tolerance as 3 nodes, with worse write overhead!',
        ],
        codeBlock: {
          lang: 'text',
          title: 'Raft Quorum Fault-Tolerance Cheat Sheet',
          code: `N = 3 nodes -> Quorum = 2 -> Tolerates 1 failure  (Standard HA across 3 AZs)
N = 4 nodes -> Quorum = 3 -> Tolerates 1 failure  (WORSE than 3! Never deploy 4)
N = 5 nodes -> Quorum = 3 -> Tolerates 2 failures (Survives 1 planned maintenance + 1 surprise crash)
N = 7 nodes -> Quorum = 4 -> Tolerates 3 failures (Higher write RTT; rarely needed)`,
        },
        checkpoint: {
          question: 'Why does a 5-node Raft cluster beat a 3-node cluster operationally even if you only expect 1 unexpected crash?',
          answer:
            'Because during planned maintenance (OS patching / rolling restart of 1 node), a 3-node cluster has ZERO remaining fault tolerance—one surprise crash takes the whole cluster down! A 5-node cluster survives 1 node down for maintenance PLUS 1 surprise crash.',
        },
      },
      {
        id: 'ch10-s3',
        heading: '10.3 Two-Phase Commit (2PC) vs. Consensus',
        lead: '2PC commits a transaction atomically across multiple shards—but blocks indefinitely if the coordinator crashes in-doubt.',
        paragraphs: [
          'In **Two-Phase Commit (2PC)**, a coordinator asks every participating shard in Phase 1 (`Prepare`): "can you promise to commit this?" Once a shard replies `YES`, it has surrendered its right to abort and holds locks until Phase 2 (`Commit` or `Abort`).',
          'The famous flaw of naive 2PC: if the coordinator crashes *after* participants vote `YES` but *before* sending `Commit`, every participant stays stuck holding locks ("in doubt") until the coordinator recovers! How do Spanner and CockroachDB make cross-shard transactions non-blocking? They run **2PC on top of Raft/Paxos replicated groups**, so the coordinator itself is a fault-tolerant consensus group that never stays down.',
        ],
      },
      {
        id: 'ch10-s4',
        heading: '10.4 Lamport Timestamps & Vector Clocks: Ordering Without Wall Clocks',
        lead: 'If physical clocks lie, logical counters carried inside every network message let nodes agree on causality cleanly.',
        paragraphs: [
          'A **Lamport Timestamp** is a tiny pair `(counter, node_id)`: every node increments its local counter on each event, attaches it to every outgoing message, and on receiving a message sets `counter = max(local, received) + 1`. This guarantees a clean total order consistent with causality (`if A caused B, then L(A) < L(B)`). However, Lamport timestamps have TWO crucial limits: (1) looking at `L(A) < L(B)` cannot tell you whether A caused B or they were truly concurrent; and (2) you cannot decide global uniqueness (like claiming a username) using Lamport timestamps alone without checking all other nodes!',
          '**Vector Clocks** store an array of counters `[c_A, c_B, c_C]` (one entry per node). Comparing two vectors instantly tells you whether `A → B` (every entry of A ≤ B), `B → A`, or **`A || B` (genuinely concurrent conflict!)**.',
        ],
        miniLabId: 'vector-clocks',
      },
      {
        id: 'ch10-s5',
        heading: '10.5 Total Order Broadcast ↔ Consensus & The FLP Impossibility Result',
        lead: 'Why do so many distributed problems reduce to the exact same Raft/Paxos core—and why can’t any consensus algorithm terminate deterministically in a purely async network?',
        paragraphs: [
          '**Total Order Broadcast** guarantees two things: (1) Reliable delivery (no messages lost) and (2) Totally ordered delivery (every node receives all messages in the exact same order). Remarkably, Total Order Broadcast, Linearizable Compare-and-Set, Atomic Commit, and Consensus are all **mathematically equivalent**—if you can solve any one of them, you can build all the others! That’s why a single Raft log powers leader election, distributed locks, and replicated state machines.',
          'The famous **FLP Impossibility Result** (Fischer, Lynch, Paterson, 1985) proves that in a strictly *asynchronous* network (no clocks, no timeouts), NO deterministic algorithm can always reach consensus if even ONE node can crash. How do Raft and Paxos work in real life? They relax the model to **Partially Synchronous** using randomized election timeouts—preserving Safety 100% of the time and achieving Liveness whenever messages flow normally.',
        ],
      },
      {
        id: 'ch10-s6',
        heading: '10.6 ZooKeeper / etcd Coordination Primitives & Sagas vs. 2PC',
        lead: 'Never implement Raft yourself—delegate cluster coordination to etcd/ZooKeeper, and coordinate long-running business workflows with Sagas.',
        paragraphs: [
          'Applications rarely run consensus directly on user rows; instead they delegate small, low-throughput control-plane metadata (a few MBs) to **etcd** or **ZooKeeper**, which expose four battle-tested primitives: (1) **Linearizable atomic operations** (leases + fencing tokens like `zxid` / `revision`), (2) **Total ordering of operations**, (3) **Failure detection via Ephemeral Nodes** (auto-deleted when a leader’s heartbeat session expires!), and (4) **Change Watches** (push notifications when a shard moves or leader changes, avoiding polling storms).',
          'For multi-service business workflows (e.g., Book Flight → Book Hotel → Charge Card across independent microservices where 2PC isn’t possible), use the **Saga Pattern**: a sequence of local ACID transactions where each step has a compensating action (`CancelFlight`, `RefundCard`) orchestrated via a durable workflow engine (like **Temporal**) or choreography events if a later step fails.',
        ],
      },
    ],
    tradeoffs: [
      {
        option: 'Consensus-Backed (Raft / Paxos)',
        bestFor: 'Leader election, distributed locks, unique constraints, cluster metadata (`etcd`, KRaft)',
        tradeoff: 'Quorum RTT write latency; minority partition unavailable during netsplit',
        examples: 'etcd, ZooKeeper, CockroachDB, Google Spanner, Kafka KRaft',
      },
      {
        option: 'Causal / Eventual Consistency',
        bestFor: 'High availability under partitions, global low-latency edge reads/writes',
        tradeoff: 'Clients may temporarily observe stale or concurrent state requiring conflict resolution',
        examples: 'Cassandra, DynamoDB (eventual reads), DNS',
      },
      {
        option: 'Two-Phase Commit (2PC) over Raft',
        bestFor: 'Atomic cross-shard distributed SQL transactions',
        tradeoff: 'Higher cross-shard latency + lock duration; avoid if single-shard partitioning suffices',
        examples: 'Google Spanner, CockroachDB, TiDB',
      },
    ],
    drills: [
      {
        id: 'ch10-d1',
        tag: 'Raft Netsplit',
        prompt:
          'You deploy a 5-node Raft cluster (`etcd`). A network partition isolates `{N1, N2}` from `{N3, N4, N5}`. N1 was the previous leader (Term 1). A client sends `SET x = 42` to N1 while another sends `SET x = 99` to newly elected Leader N3 (Term 2). What happens?',
        options: [
          'Both writes commit, causing permanent split-brain divergence',
          'N1’s write cannot reach a majority quorum (needs 3/5) so it stalls/fails; N3’s write commits across `{N3, N4, N5}`, and when the partition heals, N1 & N2 step down and adopt Term 2 + `x = 99`',
          'The entire 5-node cluster halts until the partition heals',
          'N1 keeps leadership because it had the lower node ID',
        ],
        correctIndex: 1,
        explanation:
          'Majority quorum intersection guarantees at most one partition can hold `≥ 3` of 5 nodes. N3’s higher term safely commits `x = 99` and heals N1/N2 upon reconnection.',
      },
      {
        id: 'ch10-d2',
        tag: 'Quorum Sizing',
        prompt:
          'An architect proposes deploying a 4-node `etcd` Raft cluster split evenly across 2 availability zones (2 nodes in AZ-1, 2 nodes in AZ-2) for "high availability." Why will this design fail catastrophically?',
        options: [
          'Raft forbids running across multiple AZs',
          'A single AZ failure (or link cut between AZ-1 and AZ-2) leaves only 2 of 4 nodes reachable—which is NOT a strict majority (`≥ 3`), halting the entire cluster!',
          '4 nodes use 4× more disk space than 5 nodes',
          'Raft requires at least 7 nodes to elect a leader',
        ],
        correctIndex: 1,
        explanation:
          'Always deploy an odd number of nodes across 3+ failure domains (e.g., 3 nodes across 3 AZs, or 5 nodes across 3 AZs) so losing any 1 AZ still leaves a strict majority.',
      },
      {
        id: 'ch10-d3',
        tag: 'Linearizability vs. Serializability',
        prompt:
          'Which statement accurately distinguishes **Linearizability** from **Serializability**?',
        options: [
          'They are exact synonyms for ACID transactions',
          'Linearizability is a recency guarantee on individual objects (once a write completes, all later reads see it); Serializability is an isolation guarantee that multi-object transactions behave as if run in some serial order',
          'Serializability only applies to NoSQL databases, while Linearizability only applies to SQL',
          'Linearizability is weaker than Eventual Consistency',
        ],
        correctIndex: 1,
        explanation:
          'Linearizability = single-object real-time recency; Serializability = multi-object transaction isolation. Combining both gives Strict Serializability.',
      },
      {
        id: 'ch10-d4',
        tag: 'Lamport vs. Consensus',
        prompt:
          'Two users in different data centers try to register the exact same username `"alice"` simultaneously. Why can’t **Lamport Timestamps** alone decide immediately whether User 1’s registration succeeded?',
        options: [
          'Lamport timestamps only work with integers up to 255',
          'Lamport timestamps define an order *after* you have collected all operations, so Node 1 cannot know whether Node 2 is concurrently registering `"alice"` with a lower timestamp until it coordinates via Consensus / Total Order Broadcast!',
          'Lamport timestamps jump backward during NTP sync',
          'Usernames cannot be hashed',
        ],
        correctIndex: 1,
        explanation:
          'Lamport timestamps order events in hindsight, NOT in real time across uncoordinated nodes. Claiming a globally unique username immediately requires Linearizability / Consensus.',
      },
      {
        id: 'ch10-d5',
        tag: 'ZooKeeper / etcd Primitives',
        prompt:
          'How does Kubernetes (`etcd`) or Kafka automatically detect that a leader pod crashed and trigger leader election without every follower polling in a tight loop?',
        options: [
          'By pinging the pod’s wall clock via NTP',
          'The leader holds a Lease / Ephemeral Node kept alive by heartbeats; when the leader dies, the lease expires, `etcd`/ZooKeeper atomically deletes the key and fires a **Watch notification** to waiting followers',
          'By running a full MapReduce job every 5 seconds',
          'By locking every client’s browser tab',
        ],
        correctIndex: 1,
        explanation:
          'Ephemeral nodes / Leases + Push Watches + Linearizable CAS are the exact consensus-backed coordination primitives that make ZooKeeper and etcd indispensable.',
      },
    ],
  },
];

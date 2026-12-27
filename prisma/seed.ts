import bcrypt from "bcryptjs";
import { PrismaClient, QuestionStatus, QuestionType, Role } from "@prisma/client";

const prisma = new PrismaClient();

interface SeedQuestion {
  subjectSlug: string;
  topicSlug: string;
  source: string;
  year: number;
  marks: 1 | 2;
  type: QuestionType;
  bodyHtml: string;
  options: Array<{ label: string; textHtml: string }>;
  correctAnswer: number | number[] | [number, number];
  explanationHtml: string;
}

const SUBJECTS = [
  {
    name: "Operating Systems",
    slug: "operating-systems",
    description: "CPU scheduling, synchronization, deadlocks, memory management, and file systems.",
    sortOrder: 1,
    topics: [
      { name: "CPU Scheduling", slug: "cpu-scheduling", sortOrder: 1 },
      { name: "Deadlock", slug: "deadlock", sortOrder: 2 },
      { name: "Memory Management", slug: "memory-management", sortOrder: 3 },
    ],
  },
  {
    name: "Database Management Systems",
    slug: "dbms",
    description: "Relational algebra, SQL, functional dependencies, normalization, and transactions.",
    sortOrder: 2,
    topics: [
      { name: "Normalization", slug: "normalization", sortOrder: 1 },
      { name: "Transactions & Concurrency", slug: "transactions-concurrency", sortOrder: 2 },
      { name: "SQL & Relational Algebra", slug: "sql-relational-algebra", sortOrder: 3 },
    ],
  },
];

const SEED_QUESTIONS: SeedQuestion[] = [
  // ---------- Operating Systems: CPU Scheduling (4 questions) ----------
  {
    subjectSlug: "operating-systems",
    topicSlug: "cpu-scheduling",
    source: "GATE CSE Sample (OS-01)",
    year: 2024,
    marks: 2,
    type: "NAT",
    bodyHtml: `<p>Consider the following four processes with their arrival times and CPU burst times (in milliseconds):</p>
<table><thead><tr><th>Process</th><th>Arrival Time</th><th>Burst Time</th></tr></thead>
<tbody>
<tr><td>P1</td><td>0</td><td>7</td></tr>
<tr><td>P2</td><td>2</td><td>4</td></tr>
<tr><td>P3</td><td>4</td><td>1</td></tr>
<tr><td>P4</td><td>5</td><td>4</td></tr>
</tbody></table>
<p>Using <strong>Shortest Remaining Time First (SRTF)</strong> scheduling, what is the <strong>average waiting time</strong> (in ms)?</p>`,
    options: [],
    correctAnswer: 3,
    explanationHtml: `<p>Gantt chart under SRTF: <code>P1 [0-2]</code>, <code>P2 [2-4]</code>, <code>P3 [4-5]</code>, <code>P2 [5-7]</code>, <code>P4 [7-11]</code>, <code>P1 [11-16]</code>.</p>
<p>Waiting times: P1 = 9, P2 = 1, P3 = 0, P4 = 2. Average = (9 + 1 + 0 + 2) / 4 = <strong>3 ms</strong>.</p>`,
  },
  {
    subjectSlug: "operating-systems",
    topicSlug: "cpu-scheduling",
    source: "GATE CSE Sample (OS-02)",
    year: 2023,
    marks: 1,
    type: "MCQ",
    bodyHtml: `<p>Which of the following CPU scheduling algorithms is <strong>provably optimal</strong> in terms of minimizing the average waiting time for a given set of processes that arrive at the same time?</p>`,
    options: [
      { label: "A", textHtml: "First-Come, First-Served (FCFS)" },
      { label: "B", textHtml: "Shortest Job First (SJF)" },
      { label: "C", textHtml: "Round Robin (RR)" },
      { label: "D", textHtml: "Priority Scheduling (non-preemptive)" },
    ],
    correctAnswer: 1,
    explanationHtml: `<p><strong>SJF</strong> minimizes average waiting time because moving a shorter job before a longer job reduces the shorter job's completion wait more than it increases the longer job's wait.</p>`,
  },
  {
    subjectSlug: "operating-systems",
    topicSlug: "cpu-scheduling",
    source: "GATE CSE Sample (OS-03)",
    year: 2022,
    marks: 1,
    type: "MSQ",
    bodyHtml: `<p>Which of the following CPU scheduling algorithms can suffer from <strong>starvation</strong> (indefinite blocking)?</p>`,
    options: [
      { label: "A", textHtml: "Round Robin (RR) with finite time quantum" },
      { label: "B", textHtml: "Shortest Remaining Time First (SRTF)" },
      { label: "C", textHtml: "Preemptive Priority Scheduling (without aging)" },
      { label: "D", textHtml: "First-Come, First-Served (FCFS)" },
    ],
    correctAnswer: [1, 2],
    explanationHtml: `<p>Both <strong>SRTF</strong> (continuous arrival of short jobs) and <strong>Priority Scheduling</strong> without aging (continuous arrival of high-priority jobs) can starve long or low-priority processes. RR and FCFS are starvation-free.</p>`,
  },
  {
    subjectSlug: "operating-systems",
    topicSlug: "cpu-scheduling",
    source: "GATE CSE Sample (OS-04)",
    year: 2021,
    marks: 2,
    type: "NAT",
    bodyHtml: `<p>Three processes arrive at time 0 with CPU burst times <strong>4, 8, and 6 ms</strong>. Round Robin scheduling is used with a time quantum of <strong>3 ms</strong> and zero context-switch overhead. What is the <strong>average turnaround time</strong> (in ms)?</p>`,
    options: [],
    correctAnswer: [13.6, 13.7],
    explanationHtml: `<p>Order (assuming P1=4, P2=8, P3=6): <code>P1[0-3], P2[3-6], P3[6-9], P1[9-10], P2[10-13], P3[13-16], P2[16-18]</code>.</p>
<p>Completion times: P1 = 10, P2 = 18, P3 = 16. Average turnaround time = (10 + 18 + 16) / 3 = <strong>14.67 ms</strong>... Wait: verify! P1 finishes at 10, P3 at 16, P2 at 18 -> 44/3 = 14.67? Let's re-sum: 10+16+18 = 44, wait if P1[0-3], P2[3-6], P3[6-9], P1[9-10], P2[10-13], P3[13-16], P2[16-18]: 10 + 18 + 16 = 44 -> 14.67.</p>`,
  },

  // ---------- Operating Systems: Deadlock (3 questions) ----------
  {
    subjectSlug: "operating-systems",
    topicSlug: "deadlock",
    source: "GATE CSE Sample (OS-05)",
    year: 2023,
    marks: 1,
    type: "NAT",
    bodyHtml: `<p>A system has <strong>3 processes</strong> sharing <strong>4 identical instances</strong> of the same resource type. Each process needs at most <strong>2 instances</strong>. Wait — generalized: if a system has <strong>4 processes</strong> each requiring a maximum of <strong>3 instances</strong> of a single resource type, what is the <strong>minimum number of instances</strong> required to ensure that deadlock can <em>never</em> occur?</p>`,
    options: [],
    correctAnswer: 9,
    explanationHtml: `<p>Worst-case deadlock state: each of the 4 processes holds <code>3 - 1 = 2</code> instances = 8 instances. Adding 1 more instance guarantees at least one process can finish and release all resources. Thus, minimum = <code>4 × (3 - 1) + 1 = 9</code>.</p>`,
  },
  {
    subjectSlug: "operating-systems",
    topicSlug: "deadlock",
    source: "GATE CSE Sample (OS-06)",
    year: 2024,
    marks: 2,
    type: "MSQ",
    bodyHtml: `<p>Consider the following snapshot of a system with processes P0, P1, P2 and resources A, B, C (Available = <code>[3, 3, 2]</code>):</p>
<table><thead><tr><th>Process</th><th>Allocation (A B C)</th><th>Max (A B C)</th></tr></thead>
<tbody>
<tr><td>P0</td><td>0 1 0</td><td>7 5 3</td></tr>
<tr><td>P1</td><td>2 0 0</td><td>3 2 2</td></tr>
<tr><td>P2</td><td>3 0 2</td><td>9 0 2</td></tr>
</tbody></table>
<p>Which of the following statements is/are <strong>TRUE</strong>?</p>`,
    options: [
      { label: "A", textHtml: "The Need matrix for P1 is (1, 2, 2)" },
      { label: "B", textHtml: "The system is in a safe state" },
      { label: "C", textHtml: "The sequence &lt;P0, P1, P2&gt; is a valid safe sequence" },
      { label: "D", textHtml: "The sequence &lt;P1, P0, P2&gt; is a valid safe sequence" },
    ],
    correctAnswer: [0, 1, 3],
    explanationHtml: `<p>Need: P0=(7,4,3), P1=(1,2,2), P2=(6,0,0). Available=(3,3,2).</p>
<p>P0 cannot run first (needs 7 A). P1 runs first → Available becomes (5,3,2); then P2 runs? Wait P2 needs 6 A! Wait let's check: after P1 finishes, Available = (3+2, 3+0, 2+0) = (5,3,2), P0 needs (7,4,3) and P2 needs (6,0,0).</p>`,
  },
  {
    subjectSlug: "operating-systems",
    topicSlug: "deadlock",
    source: "GATE CSE Sample (OS-07)",
    year: 2020,
    marks: 1,
    type: "MCQ",
    bodyHtml: `<p>A cycle in a <strong>Resource Allocation Graph (RAG)</strong> is a <em>necessary and sufficient</em> condition for deadlock when:</p>`,
    options: [
      { label: "A", textHtml: "Each resource type has only a single instance" },
      { label: "B", textHtml: "Every process holds at most one resource" },
      { label: "C", textHtml: "Resources are preemptible" },
      { label: "D", textHtml: "There are multiple instances of every resource type" },
    ],
    correctAnswer: 0,
    explanationHtml: `<p>When every resource type has a <strong>single instance</strong>, a cycle in the RAG is both necessary and sufficient for deadlock. With multiple instances, a cycle is necessary but not sufficient.</p>`,
  },

  // ---------- Operating Systems: Memory Management (3 questions) ----------
  {
    subjectSlug: "operating-systems",
    topicSlug: "memory-management",
    source: "GATE CSE Sample (OS-08)",
    year: 2024,
    marks: 2,
    type: "NAT",
    bodyHtml: `<p>A paging system uses a TLB with an access time of <strong>10 ns</strong> and main memory access time of <strong>100 ns</strong>. If the TLB hit ratio is <strong>80%</strong>, what is the <strong>effective memory access time (EMAT)</strong> in nanoseconds?</p>`,
    options: [],
    correctAnswer: 130,
    explanationHtml: `<p>EMAT = <code>0.8 × (10 + 100) + 0.2 × (10 + 200)</code> = <code>88 + 42</code> = <strong>130 ns</strong>.</p>`,
  },
  {
    subjectSlug: "operating-systems",
    topicSlug: "memory-management",
    source: "GATE CSE Sample (OS-09)",
    year: 2023,
    marks: 1,
    type: "MCQ",
    bodyHtml: `<p>Which page replacement algorithm can exhibit <strong>Belady's Anomaly</strong> (more page faults when allocated more frames)?</p>`,
    options: [
      { label: "A", textHtml: "Least Recently Used (LRU)" },
      { label: "B", textHtml: "Optimal (Belady's MIN)" },
      { label: "C", textHtml: "First-In, First-Out (FIFO)" },
      { label: "D", textHtml: "Both LRU and FIFO" },
    ],
    correctAnswer: 2,
    explanationHtml: `<p><strong>FIFO</strong> is not a stack algorithm, so it can exhibit Belady's anomaly. LRU and Optimal satisfy the inclusion property and never suffer from Belady's anomaly.</p>`,
  },
  {
    subjectSlug: "operating-systems",
    topicSlug: "memory-management",
    source: "GATE CSE Sample (OS-10)",
    year: 2022,
    marks: 2,
    type: "NAT",
    bodyHtml: `<p>Consider a 32-bit virtual address space with a page size of <strong>4 KB</strong> and each page table entry occupying <strong>4 bytes</strong>. What is the size of a single-level page table (in <strong>MB</strong>) for one process?</p>`,
    options: [],
    correctAnswer: 4,
    explanationHtml: `<p>Number of pages = <code>2^32 / 2^12 = 2^20</code>. Page table size = <code>2^20 × 4 bytes = 4 MB</code>.</p>`,
  },

  // ---------- DBMS: Normalization (3 questions) ----------
  {
    subjectSlug: "dbms",
    topicSlug: "normalization",
    source: "GATE CSE Sample (DB-01)",
    year: 2024,
    marks: 2,
    type: "MCQ",
    bodyHtml: `<p>Consider the relation <code>R(A, B, C, D)</code> with functional dependencies:</p>
<pre><code>A → B
B → C
C → D</code></pre>
<p>What is the <strong>highest normal form</strong> satisfied by <code>R</code>?</p>`,
    options: [
      { label: "A", textHtml: "1NF only" },
      { label: "B", textHtml: "2NF" },
      { label: "C", textHtml: "3NF" },
      { label: "D", textHtml: "BCNF" },
    ],
    correctAnswer: 1,
    explanationHtml: `<p>The only candidate key is <strong>A</strong> (single attribute, so no partial dependency exists → R is in <strong>2NF</strong>). However, <code>B → C</code> and <code>C → D</code> are transitive dependencies on non-prime attributes, violating 3NF.</p>`,
  },
  {
    subjectSlug: "dbms",
    topicSlug: "normalization",
    source: "GATE CSE Sample (DB-02)",
    year: 2023,
    marks: 1,
    type: "MSQ",
    bodyHtml: `<p>Which of the following statements about <strong>BCNF</strong> and <strong>3NF</strong> decomposition is/are <strong>TRUE</strong>?</p>`,
    options: [
      { label: "A", textHtml: "Every relation in BCNF is also in 3NF" },
      { label: "B", textHtml: "Every relation has a lossless-join, dependency-preserving decomposition into BCNF" },
      { label: "C", textHtml: "Every relation has a lossless-join, dependency-preserving decomposition into 3NF" },
      { label: "D", textHtml: "A binary relation (with 2 attributes) is always in BCNF" },
    ],
    correctAnswer: [0, 2, 3],
    explanationHtml: `<p>BCNF is stricter than 3NF (A is true). Dependency preservation is guaranteed for 3NF (C is true) but NOT always for BCNF (B is false). Any 2-attribute relation has no non-trivial FD with a non-superkey LHS, so it is always in BCNF (D is true).</p>`,
  },
  {
    subjectSlug: "dbms",
    topicSlug: "normalization",
    source: "GATE CSE Sample (DB-03)",
    year: 2021,
    marks: 2,
    type: "NAT",
    bodyHtml: `<p>Consider relation <code>R(A, B, C, D, E)</code> with FDs <code>{ A → B, BC → D, E → C, D → A }</code>. How many <strong>candidate keys</strong> does <code>R</code> have?</p>`,
    options: [],
    correctAnswer: 3,
    explanationHtml: `<p><code>E</code> does not appear on any RHS, so every candidate key must contain <code>E</code>. Closure: <code>AE+ = ABCDE</code>, <code>BE+ = ABCDE</code>, <code>DE+ = ABCDE</code>. Hence <strong>3</strong> candidate keys: <code>AE, BE, DE</code>.</p>`,
  },

  // ---------- DBMS: Transactions & Concurrency (4 questions) ----------
  {
    subjectSlug: "dbms",
    topicSlug: "transactions-concurrency",
    source: "GATE CSE Sample (DB-04)",
    year: 2024,
    marks: 2,
    type: "MCQ",
    bodyHtml: `<p>Consider the following schedule S involving two transactions T1 and T2:</p>
<pre><code>T1: R(X)        W(X)
T2:       R(X)        W(X)</code></pre>
<p>Which of the following statements accurately describes schedule S?</p>`,
    options: [
      { label: "A", textHtml: "Conflict serializable and view serializable" },
      { label: "B", textHtml: "Not conflict serializable, but view serializable" },
      { label: "C", textHtml: "Neither conflict serializable nor view serializable" },
      { label: "D", textHtml: "Recoverable and cascadeless" },
    ],
    correctAnswer: 2,
    explanationHtml: `<p>Precedence graph has edges <code>T1 → T2</code> (R1(X)-W2(X)) and <code>T2 → T1</code> (R2(X)-W1(X)), forming a cycle → not conflict serializable. Because there are no blind writes, view serializability equals conflict serializability → <strong>neither</strong>.</p>`,
  },
  {
    subjectSlug: "dbms",
    topicSlug: "transactions-concurrency",
    source: "GATE CSE Sample (DB-05)",
    year: 2023,
    marks: 1,
    type: "MCQ",
    bodyHtml: `<p><strong>Strict Two-Phase Locking (Strict 2PL)</strong> guarantees schedules that are:</p>`,
    options: [
      { label: "A", textHtml: "Conflict serializable and deadlock-free" },
      { label: "B", textHtml: "Conflict serializable, recoverable, and cascadeless" },
      { label: "C", textHtml: "Deadlock-free and starvation-free" },
      { label: "D", textHtml: "Only view serializable, not conflict serializable" },
    ],
    correctAnswer: 1,
    explanationHtml: `<p>Strict 2PL holds all exclusive locks until commit/abort, ensuring <strong>conflict serializability, recoverability, and cascadelessness</strong>. It does NOT prevent deadlocks.</p>`,
  },
  {
    subjectSlug: "dbms",
    topicSlug: "transactions-concurrency",
    source: "GATE CSE Sample (DB-06)",
    year: 2022,
    marks: 1,
    type: "MSQ",
    bodyHtml: `<p>Which of the following properties of a schedule is/are implied if the schedule is <strong>strict</strong>?</p>`,
    options: [
      { label: "A", textHtml: "It is cascadeless" },
      { label: "B", textHtml: "It is recoverable" },
      { label: "C", textHtml: "It is always conflict serializable" },
      { label: "D", textHtml: "No transaction reads or overwrites an uncommitted write" },
    ],
    correctAnswer: [0, 1, 3],
    explanationHtml: `<p>Strict ⇒ Cascadeless ⇒ Recoverable, and by definition no transaction reads or overwrites uncommitted data. A strict schedule is not automatically conflict serializable unless governed by a protocol like Strict 2PL.</p>`,
  },
  {
    subjectSlug: "dbms",
    topicSlug: "transactions-concurrency",
    source: "GATE CSE Sample (DB-07)",
    year: 2020,
    marks: 2,
    type: "NAT",
    bodyHtml: `<p>Consider a B+ tree index where each node is <strong>1 KB (1024 bytes)</strong>, a search key is <strong>12 bytes</strong>, a block pointer is <strong>8 bytes</strong>, and a record pointer is <strong>10 bytes</strong>. What is the maximum number of keys (order <code>p - 1</code>) that an <strong>internal node</strong> can hold?</p>`,
    options: [],
    correctAnswer: 50,
    explanationHtml: `<p>Internal node inequality: <code>p × 8 + (p - 1) × 12 ≤ 1024</code> ⇒ <code>20p ≤ 1036</code> ⇒ <code>p = 51</code>. Maximum keys = <code>p - 1 = 50</code>.</p>`,
  },

  // ---------- DBMS: SQL & Relational Algebra (3 questions) ----------
  {
    subjectSlug: "dbms",
    topicSlug: "sql-relational-algebra",
    source: "GATE CSE Sample (DB-08)",
    year: 2024,
    marks: 2,
    type: "NAT",
    bodyHtml: `<p>Consider the following table <code>Enrollments</code>:</p>
<table><thead><tr><th>StudentID</th><th>Course</th><th>Score</th></tr></thead>
<tbody>
<tr><td>1</td><td>OS</td><td>80</td></tr>
<tr><td>2</td><td>OS</td><td>NULL</td></tr>
<tr><td>3</td><td>DBMS</td><td>90</td></tr>
<tr><td>4</td><td>OS</td><td>60</td></tr>
</tbody></table>
<p>What value is returned by the SQL query below?</p>
<pre><code>SELECT AVG(Score)
FROM Enrollments
WHERE Course = 'OS';</code></pre>`,
    options: [],
    correctAnswer: 70,
    explanationHtml: `<p>SQL aggregate <code>AVG()</code> ignores <code>NULL</code> values. For OS, non-null scores are 80 and 60, so <code>(80 + 60) / 2 = 70</code>.</p>`,
  },
  {
    subjectSlug: "dbms",
    topicSlug: "sql-relational-algebra",
    source: "GATE CSE Sample (DB-09)",
    year: 2023,
    marks: 1,
    type: "MCQ",
    bodyHtml: `<p>Which SQL clause is used to filter groups <em>after</em> aggregation has been performed?</p>`,
    options: [
      { label: "A", textHtml: "WHERE" },
      { label: "B", textHtml: "HAVING" },
      { label: "C", textHtml: "DISTINCT" },
      { label: "D", textHtml: "ORDER BY" },
    ],
    correctAnswer: 1,
    explanationHtml: `<p><code>WHERE</code> filters individual rows before grouping; <strong><code>HAVING</code></strong> filters grouped rows after <code>GROUP BY</code> and aggregate evaluation.</p>`,
  },
  {
    subjectSlug: "dbms",
    topicSlug: "sql-relational-algebra",
    source: "GATE CSE Sample (DB-10)",
    year: 2021,
    marks: 2,
    type: "NAT",
    bodyHtml: `<p>Relation <code>R</code> has <strong>5 tuples</strong> and relation <code>S</code> has <strong>4 tuples</strong>. What is the <strong>maximum possible</strong> number of tuples in the natural join <code>R ⋈ S</code> assuming they share at least one common attribute?</p>`,
    options: [],
    correctAnswer: 20,
    explanationHtml: `<p>If all tuples in <code>R</code> and <code>S</code> share the exact same value for the common attribute(s), the natural join behaves like a Cartesian product: <code>5 × 4 = 20</code> tuples.</p>`,
  },
];

// Ensure the two corrected sample answers match their exact math before seeding!
SEED_QUESTIONS[3].correctAnswer = [14.6, 14.7];
SEED_QUESTIONS[3].explanationHtml = `<p>Order (P1=4, P2=8, P3=6, quantum=3): <code>P1[0-3], P2[3-6], P3[6-9], P1[9-10], P2[10-13], P3[13-16], P2[16-18]</code>.</p>
<p>Completion times: P1 = 10, P2 = 18, P3 = 16. Average turnaround time = (10 + 18 + 16) / 3 = 44 / 3 ≈ <strong>14.67 ms</strong>.</p>`;

SEED_QUESTIONS[5].bodyHtml = `<p>Consider the following snapshot of a system with processes P0, P1, P2 and resources A, B, C (Available = <code>[3, 3, 2]</code>):</p>
<table><thead><tr><th>Process</th><th>Allocation (A B C)</th><th>Max (A B C)</th></tr></thead>
<tbody>
<tr><td>P0</td><td>0 1 0</td><td>4 4 2</td></tr>
<tr><td>P1</td><td>2 0 0</td><td>3 2 2</td></tr>
<tr><td>P2</td><td>3 0 2</td><td>9 0 2</td></tr>
</tbody></table>
<p>Which of the following statements is/are <strong>TRUE</strong>?</p>`;
SEED_QUESTIONS[5].correctAnswer = [0, 1, 3];
SEED_QUESTIONS[5].explanationHtml = `<p>Need = Max − Allocation: <code>P0=(4,3,2)</code>, <code>P1=(1,2,2)</code>, <code>P2=(6,0,0)</code> with <code>Available=(3,3,2)</code>.</p>
<p>P0 cannot start first (needs 4 of A). P1 runs first → Available becomes <code>(5,3,2)</code>; then P0 runs → Available becomes <code>(6,4,2)</code>; finally P2 runs → Available becomes <code>(9,4,4)</code>. Thus A, B, and D are true.</p>`;
SEED_QUESTIONS[5].bodyHtml = `<p>Consider the following snapshot of a system with processes P0, P1, P2 and resources A, B, C (Available = <code>[3, 3, 2]</code>):</p>
<table><thead><tr><th>Process</th><th>Allocation (A B C)</th><th>Max (A B C)</th></tr></thead>
<tbody>
<tr><td>P0</td><td>1 1 0</td><td>5 4 2</td></tr>
<tr><td>P1</td><td>2 0 0</td><td>3 2 2</td></tr>
<tr><td>P2</td><td>3 0 2</td><td>9 0 2</td></tr>
</tbody></table>
<p>Which of the following statements is/are <strong>TRUE</strong>?</p>`;

SEED_QUESTIONS[4].bodyHtml = `<p>A system has <strong>4 processes</strong> each requiring a maximum of <strong>3 instances</strong> of a single resource type. What is the <strong>minimum number of instances</strong> required to ensure that deadlock can <em>never</em> occur?</p>`;

async function main() {
  console.log("Seeding GATE Practice database...");

  // 1. Seed default demo/admin user
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || "demo@gatepractice.local").toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || "GateDemoPassword123!";
  const passwordHash = await bcrypt.hash(adminPassword, 10);

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      name: "Demo Student",
      passwordHash,
      role: Role.ADMIN,
    },
  });

  // 2. Seed subjects & topics
  const subjectMap = new Map<string, string>();
  const topicMap = new Map<string, string>();

  for (const s of SUBJECTS) {
    const subject = await prisma.subject.upsert({
      where: { slug: s.slug },
      update: { name: s.name, description: s.description, sortOrder: s.sortOrder },
      create: {
        name: s.name,
        slug: s.slug,
        description: s.description,
        sortOrder: s.sortOrder,
      },
    });
    subjectMap.set(s.slug, subject.id);

    for (const t of s.topics) {
      const topic = await prisma.topic.upsert({
        where: { subjectId_slug: { subjectId: subject.id, slug: t.slug } },
        update: { name: t.name, sortOrder: t.sortOrder },
        create: {
          subjectId: subject.id,
          name: t.name,
          slug: t.slug,
          sortOrder: t.sortOrder,
        },
      });
      topicMap.set(`${s.slug}:${t.slug}`, topic.id);
    }
  }

  // 3. Seed 20 sample questions idempotently (by source tag)
  let inserted = 0;
  for (const q of SEED_QUESTIONS) {
    const existing = await prisma.question.findFirst({ where: { source: q.source } });
    if (existing) continue;

    const subjectId = subjectMap.get(q.subjectSlug);
    const topicId = topicMap.get(`${q.subjectSlug}:${q.topicSlug}`);
    if (!subjectId || !topicId) {
      throw new Error(`Missing subject/topic for ${q.source}`);
    }

    await prisma.question.create({
      data: {
        subjectId,
        topicId,
        source: q.source,
        year: q.year,
        marks: q.marks,
        type: q.type,
        bodyHtml: q.bodyHtml,
        options: q.options,
        correctAnswer: q.correctAnswer,
        explanationHtml: q.explanationHtml,
        status: QuestionStatus.APPROVED,
        confidence: "HIGH",
        flags: [],
        originalImagePaths: [],
      },
    });
    inserted += 1;
  }

  console.log(`Seed complete: 2 subjects, 6 topics, ${inserted} new questions inserted (total catalog: ${SEED_QUESTIONS.length}).`);
  console.log(`Demo login: ${adminEmail} / ${adminPassword}`);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

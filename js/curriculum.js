// Real STEM curriculum. Each track contains lessons; each lesson contains
// a concept block and a series of challenges. Challenge types:
//   mcq    - multiple choice
//   code   - write JS that produces a value matching the expected one
//   fill   - fill in a missing expression in a snippet
//   numeric- numeric answer with tolerance

export const TRACKS = [
  {
    id: "javascript",
    name: "JavaScript Engineering",
    icon: "code",
    accent: "#38d4ff",
    discipline: "Software",
    summary:
      "Functions, immutable data flow, async control. The patterns that show up in every modern codebase.",
    lessons: [
      {
        id: "js-1",
        title: "Closures & Pure Functions",
        minutes: 12,
        concept: `A **closure** is a function that retains access to variables from the
scope in which it was created. Closures power data privacy, currying,
and most module patterns in modern JavaScript.

A **pure function** has no side effects and returns the same output for
the same input. Pure functions are predictable, easy to test, and are
the foundation of functional programming.

\`\`\`js
function counter(start = 0) {
  let n = start;
  return () => ++n;
}
const next = counter(10);
next(); // 11
next(); // 12
\`\`\`

The inner arrow function "closes over" \`n\`. Each call to \`counter\`
creates a fresh, isolated state.`,
        skills: ["closures", "purity"],
        challenges: [
          {
            type: "mcq",
            prompt:
              "What does the second call to next() return given counter(10)?",
            options: ["10", "11", "12", "undefined"],
            answer: 2,
            explain:
              "First call returns 11, second returns 12. n is preserved between calls because the inner function closes over it.",
          },
          {
            type: "code",
            prompt:
              "Write a function makeAdder(x) that returns a function adding x to its argument. Return makeAdder(7)(8).",
            starter: "function makeAdder(x) {\n  // your code\n}\nreturn makeAdder(7)(8);",
            expected: 15,
            explain:
              "makeAdder returns a function closing over x. makeAdder(7) gives y => 7+y, then (8) applies it.",
          },
          {
            type: "mcq",
            prompt: "Which of these is NOT a pure function?",
            options: [
              "(a, b) => a + b",
              "x => x * 2",
              "() => Math.random()",
              "arr => arr.length",
            ],
            answer: 2,
            explain:
              "Math.random() introduces non-determinism — same input, different output — so it is impure.",
          },
        ],
      },
      {
        id: "js-2",
        title: "Array Composition: map / filter / reduce",
        minutes: 14,
        concept: `Modern JavaScript favors data transformations over mutating loops.
Three combinators do most of the work:

- \`map\` produces a new array of the same length: \`[1,2,3].map(x => x*x)\` → \`[1,4,9]\`
- \`filter\` keeps only elements passing a predicate: \`[1,2,3,4].filter(x => x%2===0)\` → \`[2,4]\`
- \`reduce\` collapses an array to a single value with an accumulator

\`\`\`js
const total = items.reduce((sum, item) => sum + item.price, 0);
\`\`\`

Composing these is more declarative and parallelizable than imperative loops.`,
        skills: ["arrays", "composition"],
        challenges: [
          {
            type: "code",
            prompt:
              "Given const arr = [3, 5, 8, 13, 21], return the sum of the squares of the EVEN numbers.",
            starter:
              "const arr = [3, 5, 8, 13, 21];\n// return the sum of squares of even numbers\nreturn /* your expression */;",
            expected: 64,
            explain: "Filter to evens (8), square (64), reduce by sum (64).",
          },
          {
            type: "fill",
            prompt:
              "Complete the reducer to count occurrences of each word in words.",
            snippet:
              "const words = ['a','b','a','c','b','a'];\nconst counts = words.reduce((acc, w) => {\n  acc[w] = ___;\n  return acc;\n}, {});\nreturn counts.a;",
            answer: "(acc[w] || 0) + 1",
            expected: 3,
            explain:
              "Default the missing key to 0, then add 1. counts.a ends at 3.",
          },
          {
            type: "mcq",
            prompt:
              "What is the time complexity of arr.map(f).filter(g).reduce(h)?",
            options: ["O(n^3)", "O(n log n)", "O(n)", "O(1)"],
            answer: 2,
            explain:
              "Each pass is O(n); three passes is still linear: O(3n) = O(n).",
          },
        ],
      },
      {
        id: "js-3",
        title: "Promises & Async Control Flow",
        minutes: 16,
        concept: `\`async\` functions return Promises. \`await\` pauses execution until the
Promise settles. Two patterns matter most for production code:

**Sequential** — one waits for the previous:
\`\`\`js
const a = await fetchA();
const b = await fetchB(a);
\`\`\`

**Parallel** — independent calls dispatched together:
\`\`\`js
const [a, b] = await Promise.all([fetchA(), fetchB()]);
\`\`\`

Doing parallel work serially is one of the most common avoidable
performance bugs in production JavaScript.`,
        skills: ["async", "performance"],
        challenges: [
          {
            type: "mcq",
            prompt:
              "Each fetch takes 1s. Sequential awaits of three independent calls take how long?",
            options: ["1s", "2s", "3s", "0.33s"],
            answer: 2,
            explain:
              "Awaited sequentially, latency adds: 1+1+1 = 3 seconds. Promise.all would take ~1s.",
          },
          {
            type: "mcq",
            prompt: "What does Promise.all reject with if any promise fails?",
            options: [
              "An array of all errors",
              "The first error to settle, others ignored",
              "It always resolves with successes",
              "It throws synchronously",
            ],
            answer: 1,
            explain:
              "Promise.all short-circuits on the first rejection. Use Promise.allSettled for full visibility.",
          },
          {
            type: "code",
            prompt:
              "Implement parallelSum: take an array of async () => number and return the sum of their resolved values. Test data given.",
            starter:
              "async function parallelSum(fns) {\n  // your code\n}\nconst fns = [async () => 2, async () => 3, async () => 5];\nreturn await parallelSum(fns);",
            expected: 10,
            explain:
              "Map each fn to its returned promise, Promise.all, reduce the resolved values.",
            async: true,
          },
        ],
      },
    ],
  },
  {
    id: "statistics",
    name: "Statistics for Engineers",
    icon: "chart",
    accent: "#2ff0b0",
    discipline: "Quantitative",
    summary:
      "Reasoning under uncertainty: distributions, sampling, hypothesis tests. The vocabulary of evidence-based decisions.",
    lessons: [
      {
        id: "stat-1",
        title: "Mean, Median & Variance",
        minutes: 11,
        concept: `Three numbers summarize a sample:

- **Mean** is the arithmetic average; sensitive to outliers.
- **Median** is the middle value when sorted; robust to outliers.
- **Variance** measures spread: average squared distance from the mean.
  Standard deviation is its square root, in the same units as the data.

For salaries with one founder earning 100×, the mean misleads — the
median tells you what a typical employee actually makes.`,
        skills: ["descriptive", "central-tendency"],
        challenges: [
          {
            type: "numeric",
            prompt:
              "Compute the median of [3, 1, 4, 1, 5, 9, 2, 6, 5, 3].",
            answer: 3.5,
            tolerance: 0.001,
            explain:
              "Sorted: 1,1,2,3,3,4,5,5,6,9. Middle two are 3 and 4. Median = 3.5.",
          },
          {
            type: "numeric",
            prompt:
              "Sample variance (with n-1 denominator) of [2, 4, 4, 4, 5, 5, 7, 9]. Round to 2 decimals.",
            answer: 4.57,
            tolerance: 0.05,
            explain:
              "Mean = 5. Sum of (xi-5)^2 = 9+1+1+1+0+0+4+16 = 32. Divide by n-1 = 7. Variance ≈ 4.571.",
          },
          {
            type: "mcq",
            prompt:
              "A team's response-time distribution is right-skewed. Which is highest?",
            options: ["Mean", "Median", "Mode", "They're equal"],
            answer: 0,
            explain:
              "Right skew (a long right tail) pulls the mean above the median, which sits above the mode.",
          },
        ],
      },
      {
        id: "stat-2",
        title: "Probability & Bayes",
        minutes: 14,
        concept: `**Conditional probability**: P(A|B) = P(A ∩ B) / P(B).

**Bayes' theorem** flips the conditioning:
$$P(A|B) = \\frac{P(B|A)\\,P(A)}{P(B)}$$

A test that is "99% accurate" tells you almost nothing without the base
rate. If a disease affects 1 in 10,000, even a 99% test produces mostly
false positives.`,
        skills: ["bayes", "probability"],
        challenges: [
          {
            type: "numeric",
            prompt:
              "Roll two fair dice. Probability the sum is 7? Give as a decimal to 3 places.",
            answer: 0.167,
            tolerance: 0.005,
            explain:
              "There are 6 ways out of 36: (1,6),(2,5),(3,4),(4,3),(5,2),(6,1). 6/36 ≈ 0.1667.",
          },
          {
            type: "numeric",
            prompt:
              "Disease prevalence 1%. Test sensitivity 99%, specificity 95%. What is P(disease | positive test)? Round to 2 decimals.",
            answer: 0.17,
            tolerance: 0.02,
            explain:
              "P(D|+) = (.99×.01) / (.99×.01 + .05×.99) = .0099 / .0594 ≈ 0.167. Despite high accuracy, base rate dominates.",
          },
          {
            type: "mcq",
            prompt:
              "Two events A and B are independent if and only if:",
            options: [
              "P(A) = P(B)",
              "P(A ∩ B) = P(A) × P(B)",
              "P(A | B) = 1",
              "P(A ∪ B) = P(A) + P(B)",
            ],
            answer: 1,
            explain:
              "Independence means joint probability equals the product of marginals.",
          },
        ],
      },
      {
        id: "stat-3",
        title: "Sampling & p-values",
        minutes: 13,
        concept: `A **p-value** is the probability of observing data at least as extreme
as the sample, *assuming the null hypothesis is true*. It is **not** the
probability that the null is true.

Treat p < 0.05 as a convention, not a verdict. Practical significance
(effect size, confidence intervals) carries more decision-relevant
information than crossing an arbitrary threshold.`,
        skills: ["inference", "p-values"],
        challenges: [
          {
            type: "mcq",
            prompt: "A p-value of 0.03 means:",
            options: [
              "There is a 3% probability the null hypothesis is true.",
              "The effect is large.",
              "If the null were true, data this extreme would occur ~3% of the time.",
              "We should reject the alternative hypothesis.",
            ],
            answer: 2,
            explain:
              "The p-value is the tail probability under the null distribution; nothing more.",
          },
          {
            type: "mcq",
            prompt:
              "Doubling sample size while keeping the effect constant generally:",
            options: [
              "Increases p-value",
              "Decreases p-value",
              "Has no effect",
              "Inverts the test direction",
            ],
            answer: 1,
            explain:
              "Larger samples shrink standard errors, raising the test statistic and lowering p.",
          },
          {
            type: "numeric",
            prompt:
              "n=100, sample mean 102, sample SD 10. One-sample z against H0: μ=100. What is the test statistic z?",
            answer: 2.0,
            tolerance: 0.05,
            explain:
              "z = (102 − 100) / (10 / √100) = 2 / 1 = 2.0.",
          },
        ],
      },
    ],
  },
  {
    id: "algorithms",
    name: "Algorithms & Complexity",
    icon: "graph",
    accent: "#ff5fb0",
    discipline: "Computer Science",
    summary:
      "How code scales. Big-O, search and sort families, and the trade-offs that show up in interviews and incidents.",
    lessons: [
      {
        id: "algo-1",
        title: "Big-O Analysis",
        minutes: 12,
        concept: `Big-O describes how runtime grows with input size n in the worst case.
Drop constants and lower-order terms.

| Code shape                       | Class      |
|----------------------------------|------------|
| Single loop over n               | O(n)       |
| Halving each step (binary search)| O(log n)   |
| Nested loops                     | O(n²)      |
| Divide & conquer                 | O(n log n) |
| All subsets                      | O(2ⁿ)      |

Memorize these and you can ballpark almost any function in seconds.`,
        skills: ["complexity"],
        challenges: [
          {
            type: "mcq",
            prompt:
              "function f(n){ for(let i=0;i<n;i++) for(let j=i;j<n;j++) work(); }",
            options: ["O(n)", "O(n log n)", "O(n²)", "O(2ⁿ)"],
            answer: 2,
            explain:
              "Inner loop runs n + (n-1) + ... + 1 = n(n+1)/2 ≈ n²/2 = O(n²).",
          },
          {
            type: "mcq",
            prompt:
              "Best asymptotic class for sorting n integers via merge sort?",
            options: ["O(n)", "O(n log n)", "O(n²)", "O(log n)"],
            answer: 1,
            explain:
              "Merge sort divides log n times and merges in O(n) per level: O(n log n).",
          },
          {
            type: "numeric",
            prompt:
              "Doubling n from 1,000 to 2,000, an O(n²) algorithm runs how many TIMES longer? (single number)",
            answer: 4,
            tolerance: 0.001,
            explain: "(2n)² / n² = 4×.",
          },
        ],
      },
      {
        id: "algo-2",
        title: "Binary Search",
        minutes: 10,
        concept: `Binary search finds a target in a sorted array in O(log n) by halving
the search space each step.

\`\`\`js
function binarySearch(arr, target) {
  let lo = 0, hi = arr.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] === target) return mid;
    if (arr[mid] < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}
\`\`\`

The classic mistake — \`(lo + hi) / 2\` overflowing on huge arrays —
is rare in JS but worth knowing in lower-level languages.`,
        skills: ["search"],
        challenges: [
          {
            type: "numeric",
            prompt:
              "Maximum number of comparisons binary search needs on a sorted array of 1,000,000 items? (round up)",
            answer: 20,
            tolerance: 0.5,
            explain:
              "log2(1,000,000) ≈ 19.93, so up to 20 comparisons.",
          },
          {
            type: "code",
            prompt:
              "Implement binarySearch(arr, target). Return the result of binarySearch([1,3,5,7,9,11,13,15], 11).",
            starter:
              "function binarySearch(arr, target) {\n  // return the index of target, or -1\n}\nreturn binarySearch([1,3,5,7,9,11,13,15], 11);",
            expected: 5,
            explain:
              "The value 11 sits at index 5; a correct implementation finds it in 3 steps.",
          },
          {
            type: "mcq",
            prompt: "Binary search REQUIRES the array to be:",
            options: [
              "Hashable",
              "Sorted",
              "Deduplicated",
              "Power-of-two length",
            ],
            answer: 1,
            explain:
              "Sortedness is what lets you discard half the search space at each step.",
          },
        ],
      },
      {
        id: "algo-3",
        title: "Hash Maps & Sets",
        minutes: 11,
        concept: `Hash maps trade memory for O(1) average-case lookup. The classic
"two-sum" problem demonstrates the swap of O(n²) brute force for O(n)
single-pass with a map:

\`\`\`js
function twoSum(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (seen.has(need)) return [seen.get(need), i];
    seen.set(nums[i], i);
  }
}
\`\`\`

Worst-case collisions degrade hashing to O(n), but production hashes
are robust enough that you rarely care.`,
        skills: ["hashing", "search"],
        challenges: [
          {
            type: "code",
            prompt:
              "Return the count of unique elements in [4,5,4,7,8,7,7,9,5].",
            starter:
              "const arr = [4,5,4,7,8,7,7,9,5];\nreturn /* count of unique elements */;",
            expected: 5,
            explain:
              "new Set(arr).size = 5: {4,5,7,8,9}.",
          },
          {
            type: "code",
            prompt:
              "Implement twoSum(nums, target). Test with twoSum([2,7,11,15], 9). Return the second index.",
            starter:
              "function twoSum(nums, target) {\n  // return [i, j] where nums[i]+nums[j]===target\n}\nreturn twoSum([2,7,11,15], 9)[1];",
            expected: 1,
            explain: "2 + 7 = 9, indices [0, 1]. Second index is 1.",
          },
          {
            type: "mcq",
            prompt: "Average-case lookup in a well-sized hash map is:",
            options: ["O(1)", "O(log n)", "O(n)", "O(n log n)"],
            answer: 0,
            explain:
              "With low load factor and a good hash, lookups are constant on average.",
          },
        ],
      },
    ],
  },
  {
    id: "linalg",
    name: "Linear Algebra",
    icon: "matrix",
    accent: "#ffd23f",
    discipline: "Quantitative",
    summary:
      "Vectors and matrices: the language of graphics, ML, and robotics. Just enough to read papers and ship code.",
    lessons: [
      {
        id: "la-1",
        title: "Vectors & Dot Product",
        minutes: 11,
        concept: `A **vector** is an ordered list of numbers; geometrically, an arrow
from the origin.

The **dot product** of u = [u₁, u₂, …] and v = [v₁, v₂, …] is
\`u₁·v₁ + u₂·v₂ + …\`. It satisfies u·v = |u||v|cos θ, so it
measures alignment:

- u·v > 0 → same direction
- u·v = 0 → orthogonal
- u·v < 0 → opposite directions

Cosine similarity (dot product of unit vectors) is how most retrieval
and embedding systems rank similarity at scale.`,
        skills: ["vectors"],
        challenges: [
          {
            type: "numeric",
            prompt: "Dot product of [1, 2, 3] and [4, -5, 6].",
            answer: 12,
            tolerance: 0.001,
            explain: "1·4 + 2·(-5) + 3·6 = 4 - 10 + 18 = 12.",
          },
          {
            type: "mcq",
            prompt:
              "Two non-zero vectors are orthogonal if and only if their dot product is:",
            options: ["1", "0", "-1", "Their magnitudes squared"],
            answer: 1,
            explain:
              "Dot product = |u||v|cos θ. Orthogonal means cos 90° = 0.",
          },
          {
            type: "numeric",
            prompt:
              "Cosine similarity of [1,0,1] and [1,1,0]. Round to 2 decimals.",
            answer: 0.5,
            tolerance: 0.02,
            explain:
              "Dot = 1, magnitudes √2 each, similarity = 1 / 2 = 0.5.",
          },
        ],
      },
      {
        id: "la-2",
        title: "Matrix Multiplication",
        minutes: 13,
        concept: `Multiplying an m×n matrix A by an n×p matrix B yields an m×p matrix C
where C[i,j] = sum over k of A[i,k] · B[k,j]. Inner dimensions must match.

Order matters: AB ≠ BA in general. Composing transformations (rotation
then scale) is matrix multiplication, and the order in your code is
the order in which transformations apply, right to left.

A 2×2 matrix multiplied by a 2-vector gives a 2-vector — a linear
transformation of the plane.`,
        skills: ["matrices"],
        challenges: [
          {
            type: "mcq",
            prompt:
              "If A is 3×4 and B is 4×2, what is the shape of A·B?",
            options: ["3×2", "4×4", "2×3", "Undefined"],
            answer: 0,
            explain:
              "Inner dimensions match (4=4). Result has the outer dimensions: 3×2.",
          },
          {
            type: "code",
            prompt:
              "Compute the (0,0) entry of A·B for A=[[1,2],[3,4]], B=[[5,6],[7,8]].",
            starter:
              "const A = [[1,2],[3,4]];\nconst B = [[5,6],[7,8]];\n// return entry at row 0, col 0\nreturn /* expression */;",
            expected: 19,
            explain: "A[0][0]·B[0][0] + A[0][1]·B[1][0] = 1·5 + 2·7 = 19.",
          },
          {
            type: "numeric",
            prompt:
              "Determinant of [[2,1],[3,4]].",
            answer: 5,
            tolerance: 0.001,
            explain: "ad − bc = 2·4 − 1·3 = 5.",
          },
        ],
      },
      {
        id: "la-3",
        title: "Linear Transformations",
        minutes: 14,
        concept: `A linear transformation is fully specified by what it does to the
basis vectors. If T(e₁) and T(e₂) are the columns of a matrix M, then
M·v applies T to any vector v.

The determinant of M is the signed area scale factor. det(M) = 0 means
the transformation collapses the plane onto a line — the matrix is
**singular** and has no inverse.

For ML practitioners: gradient descent on a quadratic loss is exactly
iterating a linear map; the eigenstructure of that map determines
convergence speed.`,
        skills: ["transformations"],
        challenges: [
          {
            type: "mcq",
            prompt:
              "A 2×2 matrix with determinant 0 means the transformation:",
            options: [
              "Rotates by 90°",
              "Scales by 0 in every direction",
              "Collapses the plane onto a line or point",
              "Is the identity",
            ],
            answer: 2,
            explain:
              "Zero determinant ⇒ zero area ⇒ output dimension less than input ⇒ collapse.",
          },
          {
            type: "mcq",
            prompt:
              "The 2×2 rotation matrix [[cos θ, -sin θ],[sin θ, cos θ]] has determinant:",
            options: ["0", "1", "-1", "2"],
            answer: 1,
            explain:
              "cos²θ + sin²θ = 1. Pure rotations preserve area.",
          },
          {
            type: "numeric",
            prompt:
              "Apply [[2,0],[0,3]] to vector [4, 5]. Sum the components of the result.",
            answer: 23,
            tolerance: 0.001,
            explain: "Result = [8, 15]. Sum = 23.",
          },
        ],
      },
    ],
  },
];

export const RANKS = [
  { min: 1, max: 4, name: "Apprentice", tier: "I" },
  { min: 5, max: 9, name: "Apprentice", tier: "II" },
  { min: 10, max: 14, name: "Engineer", tier: "I" },
  { min: 15, max: 19, name: "Engineer", tier: "II" },
  { min: 20, max: 24, name: "Architect", tier: "I" },
  { min: 25, max: 29, name: "Architect", tier: "II" },
  { min: 30, max: 39, name: "Principal", tier: "" },
  { min: 40, max: 99, name: "Distinguished", tier: "" },
];

export const ACHIEVEMENTS = [
  {
    id: "first-blood",
    title: "First Solve",
    description: "Complete your first challenge.",
    test: (s) => s.totalChallenges >= 1,
  },
  {
    id: "lesson-done",
    title: "Lesson Closer",
    description: "Finish a complete lesson.",
    test: (s) => s.lessonsCompleted >= 1,
  },
  {
    id: "perfect-lesson",
    title: "Flawless",
    description: "Complete a lesson with no incorrect answers.",
    test: (s) => s.perfectLessons >= 1,
  },
  {
    id: "streak-3",
    title: "On a Roll",
    description: "Maintain a 3-day learning streak.",
    test: (s) => s.streak >= 3,
  },
  {
    id: "streak-7",
    title: "Habit Formed",
    description: "Maintain a 7-day learning streak.",
    test: (s) => s.streak >= 7,
  },
  {
    id: "xp-500",
    title: "Five Hundred Strong",
    description: "Earn 500 XP.",
    test: (s) => s.xp >= 500,
  },
  {
    id: "xp-2000",
    title: "Two-Thousand Club",
    description: "Earn 2,000 XP.",
    test: (s) => s.xp >= 2000,
  },
  {
    id: "polymath",
    title: "Polymath",
    description: "Solve a challenge in every track.",
    test: (s) => Object.keys(s.tracksTouched || {}).length >= 4,
  },
  {
    id: "track-master",
    title: "Track Master",
    description: "Complete every lesson in a track.",
    test: (s) => s.tracksCompleted >= 1,
  },
];

// Default seeded teammates for the corporate dashboard view.
export const SEED_TEAM = [
  {
    id: "seed-amelia",
    name: "Amelia Park",
    role: "Senior Backend Engineer",
    xp: 1820,
    streak: 12,
    tracks: { javascript: 0.9, statistics: 0.6, algorithms: 1.0, linalg: 0.3 },
  },
  {
    id: "seed-rohan",
    name: "Rohan Iyer",
    role: "Data Scientist",
    xp: 2540,
    streak: 21,
    tracks: { javascript: 0.5, statistics: 1.0, algorithms: 0.7, linalg: 0.9 },
  },
  {
    id: "seed-marta",
    name: "Marta Klein",
    role: "Frontend Engineer",
    xp: 980,
    streak: 4,
    tracks: { javascript: 1.0, statistics: 0.2, algorithms: 0.4, linalg: 0.1 },
  },
  {
    id: "seed-david",
    name: "David Okonkwo",
    role: "ML Engineer",
    xp: 3120,
    streak: 30,
    tracks: { javascript: 0.7, statistics: 0.9, algorithms: 0.9, linalg: 1.0 },
  },
  {
    id: "seed-priya",
    name: "Priya Raman",
    role: "Engineering Manager",
    xp: 1450,
    streak: 8,
    tracks: { javascript: 0.6, statistics: 0.7, algorithms: 0.6, linalg: 0.5 },
  },
];

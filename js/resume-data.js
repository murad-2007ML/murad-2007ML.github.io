// ==========================================================================
// resume-data.js — all content for Caspian Scan (resume.html)
// Edit the resume here; js/game.js only reads this object.
// Each signal is shown as "title — detail" ("title: detail" for skills).
// ==========================================================================
window.RESUME_DATA = {
  xpPerSignal: 10,

  categories: [
    { id: "education", label: "Education", code: "EDU" },
    { id: "experience", label: "Experience", code: "EXP" },
    { id: "projects", label: "Projects", code: "PRJ" },
    { id: "hackathons", label: "Hackathons", code: "HCK" },
    { id: "skills", label: "Skills", code: "SKL", separator: ": " },
  ],

  signals: [
    // ----- Education -----
    {
      category: "education",
      title: "ADA University",
      detail: "BSc Information Technologies (Expected 2030)",
    },
    {
      category: "education",
      title: "Holon Institute of Technology",
      detail: "VISTAR Center program (Jul–Sep 2026): AI, Deep Tech and satellite technologies",
    },
    {
      category: "education",
      title: "Holberton School",
      detail: "Machine Learning Program, 100% scholarship",
    },
    {
      category: "education",
      title: "Secondary School No. 115",
      detail: "entrance exam 686.1/700, 2 Certificates of Distinction",
      flags: ["topScore"],
    },

    // ----- Experience -----
    {
      category: "experience",
      title: "SeaSentry",
      detail: "CEO & Machine Learning Engineer (2026 – Present): satellite oil spill detection from Sentinel-1 SAR imagery; Azerbaijan Startup School; Creative Shock 2026 world finalist",
    },
    {
      category: "experience",
      title: "Holberton School Azerbaijan",
      detail: "Machine Learning Mentor Assistant (Nov 2026 – Present)",
    },

    // ----- Projects -----
    {
      category: "projects",
      title: "AzSL",
      detail: "built and improved the alphabet recognition model (85% accuracy)",
    },
    {
      category: "projects",
      title: "Machine Learning & Data",
      detail: "house price prediction, TEDx prediction, urban planning with computer vision",
    },
    {
      category: "projects",
      title: "Algorithmic Problem Solving",
      detail: "C++ (LeetCode, CSES, Codeforces)",
    },

    // ----- Hackathons -----
    {
      category: "hackathons",
      title: "YUNEX 2026",
      detail: "5th place (BƏRƏKƏT)",
      flags: ["podium"],
    },
    {
      category: "hackathons",
      title: "AZCON Holding Hackathon",
      detail: "3rd place (urban planning)",
      flags: ["podium"],
    },
    {
      category: "hackathons",
      title: "AzTU GameTech Bootcamp & Hackathon",
      detail: "Game Designer & Unity Developer",
    },
    {
      category: "hackathons",
      title: "AI4Cyber, AI4Business, Google Developer Groups hackathons",
    },

    // ----- Skills (one signal per group) -----
    {
      category: "skills",
      title: "Programming",
      detail: "Python, C++, SQL, DSA, OOP",
    },
    {
      category: "skills",
      title: "ML & Data",
      detail: "TensorFlow, Scikit-Learn, NumPy, Pandas, Matplotlib, Seaborn",
    },
    {
      category: "skills",
      title: "Tools",
      detail: "Git, GitHub, Linux, MySQL, MongoDB, Unity",
    },
    {
      category: "skills",
      title: "Languages",
      detail: "Azerbaijani (Native), English (B2)",
    },
  ],

  // Ranks unlock at a share of the total XP
  ranks: [
    { name: "Cadet", at: 0 },
    { name: "Analyst", at: 0.4 },
    { name: "Specialist", at: 0.7 },
    { name: "Mission Lead", at: 1 },
  ],

  // Unlock rules live in game.js, keyed by id
  achievements: [
    { id: "first", title: "First contact", text: "Classified your first signal." },
    { id: "topScore", title: "Top score", text: "Found the 686.1/700 signal." },
    { id: "podium", title: "Podium", text: "Found both hackathon placements." },
    { id: "full", title: "Full coverage", text: "Every signal classified." },
  ],
};

// ==========================================================================
// resume-data.js — all content for Murad's Island (resume.html)
// Edit the resume here; the js/island/ files only read this object.
//
// interactions: what each building / prop says (keyed by the prop ids in
//   js/island/world.js). `place` is the quest place it counts towards;
//   `unlocks` lists journal entry ids it reveals.
// journal: the readable resume. Entries stay "??? — keep exploring" until
//   something unlocks them (or the game is skipped / completed). `summary`
//   is the shorter text used on the "Profile complete" card (default: title).
// ==========================================================================
window.RESUME_DATA = {
  places: [
    { id: "ada", name: "ADA University" },
    { id: "school", name: "School No. 115" },
    { id: "holberton", name: "Holberton School" },
    { id: "seasentry", name: "SeaSentry Station" },
    { id: "lab", name: "Project Lab" },
    { id: "arena", name: "Hackathon Arena" },
  ],

  interactions: {
    sign: {
      title: "Signpost",
      lines: [
        "Welcome to my island! I'm Murad, an IT student building AI for real problems. Explore to learn about me.",
      ],
      unlocks: ["lang-az", "lang-en"],
    },

    ada: {
      place: "ada",
      title: "ADA University · Education",
      lines: [
        "I study BSc Information Technologies at ADA University in Baku — expected graduation 2030.",
        "In summer 2026 I joined the VISTAR program at Holon Institute of Technology: AI, Deep Tech and satellite technologies.",
      ],
      unlocks: ["edu-ada", "edu-hit"],
    },

    school: {
      place: "school",
      title: "School No. 115",
      lines: [
        "My university entrance exam score: 686.1 out of 700. I graduated with 2 Certificates of Distinction.",
      ],
      unlocks: ["edu-115"],
      scoreboard: { value: 686.1, max: 700 },
    },

    holberton: {
      place: "holberton",
      title: "Holberton School",
      lines: [
        "I joined Holberton's Machine Learning Program on a 100% scholarship.",
        "Since November 2026 I'm a Machine Learning Mentor Assistant here, helping students with ML concepts, projects and debugging.",
      ],
      unlocks: ["edu-holberton", "exp-holberton"],
    },

    seasentry: {
      place: "seasentry",
      title: "SeaSentry Station",
      lines: [
        "I'm CEO & Machine Learning Engineer at SeaSentry.",
        "We detect oil spills in the Caspian Sea from Sentinel-1 satellite radar images, combining AI with specialist review.",
        "SeaSentry was selected for Azerbaijan Startup School and named a Creative Shock 2026 world finalist.",
      ],
      unlocks: ["exp-seasentry"],
    },

    kiosk1: {
      place: "lab",
      title: "Project Lab · Kiosk 1",
      lines: [
        "AzSL: Azerbaijani Sign Language recognition. I built and improved the alphabet model, reaching 85% accuracy.",
      ],
      unlocks: ["prj-azsl"],
    },
    kiosk2: {
      place: "lab",
      title: "Project Lab · Kiosk 2",
      lines: [
        "Machine Learning & Data: house price prediction, TEDx prediction and urban planning with computer vision.",
      ],
      unlocks: ["prj-ml"],
    },
    kiosk3: {
      place: "lab",
      title: "Project Lab · Kiosk 3",
      lines: [
        "Algorithms in C++: LeetCode, CSES and Codeforces, practising ICPC-style problems.",
      ],
      unlocks: ["prj-algo"],
    },

    trophy5: {
      place: "arena",
      title: "Hackathon Arena · Trophy 5",
      lines: [
        "YUNEX 2026: 5th place out of 20 finalist teams with BƏRƏKƏT, an AI WhatsApp platform for farmers, buyers and carriers.",
      ],
      unlocks: ["hck-yunex"],
    },
    trophy3: {
      place: "arena",
      title: "Hackathon Arena · Trophy 3",
      lines: [
        "AZCON Holding Hackathon: 3rd place with an urban planning platform using satellite data and ML.",
      ],
      unlocks: ["hck-azcon"],
    },
    statue: {
      place: "arena",
      title: "Hackathon Arena · Controller statue",
      lines: [
        "AzTU GameTech Bootcamp: I made a thriller game as Game Designer and Unity Developer.",
      ],
      unlocks: ["hck-aztu"],
    },
    board: {
      place: "arena",
      title: "Hackathon Arena · Board",
      lines: [
        "Also competed in AI4Cyber, AI4Business and Google Developer Groups hackathons.",
      ],
      unlocks: ["hck-more"],
    },
  },

  // Skill gems, in the order they sit on the map (see GEM_SPOTS in world.js)
  gems: [
    "Python", "C++", "SQL", "TensorFlow", "Scikit-Learn", "NumPy",
    "Pandas", "Computer Vision", "Git", "Linux", "MongoDB", "Unity",
  ],

  journal: [
    {
      id: "education",
      label: "Education",
      entries: [
        { id: "edu-ada", title: "ADA University", detail: "BSc Information Technologies (Expected 2030)" },
        { id: "edu-hit", title: "Holon Institute of Technology", detail: "VISTAR Center program (Jul–Sep 2026): AI, Deep Tech and satellite technologies" },
        { id: "edu-holberton", title: "Holberton School", detail: "Machine Learning Program, 100% scholarship" },
        { id: "edu-115", title: "Secondary School No. 115", detail: "entrance exam 686.1/700, 2 Certificates of Distinction" },
      ],
    },
    {
      id: "experience",
      label: "Experience",
      entries: [
        { id: "exp-seasentry", title: "SeaSentry", summary: "SeaSentry (CEO & Machine Learning Engineer)", detail: "CEO & Machine Learning Engineer (2026 – Present): satellite oil spill detection from Sentinel-1 SAR imagery; Azerbaijan Startup School; Creative Shock 2026 world finalist" },
        { id: "exp-holberton", title: "Holberton School Azerbaijan", summary: "Holberton School Azerbaijan (Machine Learning Mentor Assistant)", detail: "Machine Learning Mentor Assistant (Nov 2026 – Present)" },
      ],
    },
    {
      id: "projects",
      label: "Projects",
      entries: [
        { id: "prj-azsl", title: "AzSL", detail: "built and improved the alphabet recognition model (85% accuracy)" },
        { id: "prj-ml", title: "Machine Learning & Data", detail: "house price prediction, TEDx prediction, urban planning with computer vision" },
        { id: "prj-algo", title: "Algorithmic Problem Solving", detail: "C++ (LeetCode, CSES, Codeforces)" },
      ],
    },
    {
      id: "hackathons",
      label: "Hackathons",
      entries: [
        { id: "hck-yunex", title: "YUNEX 2026", summary: "YUNEX 2026 (5th place)", detail: "5th place (BƏRƏKƏT)" },
        { id: "hck-azcon", title: "AZCON Holding Hackathon", summary: "AZCON Holding Hackathon (3rd place)", detail: "3rd place (urban planning)" },
        { id: "hck-aztu", title: "AzTU GameTech Bootcamp & Hackathon", detail: "Game Designer & Unity Developer" },
        { id: "hck-more", title: "AI4Cyber, AI4Business, Google Developer Groups hackathons", summary: "AI4Cyber, AI4Business, GDG hackathons" },
      ],
    },
    {
      id: "skills",
      label: "Skills",
      // A group appears once one of its gems is found; gem skills show as
      // "???" until collected, the others appear with the group.
      groups: [
        { label: "Programming", items: ["Python", "C++", "SQL", "DSA", "OOP"] },
        { label: "ML & Data", items: ["TensorFlow", "Scikit-Learn", "NumPy", "Pandas", "Computer Vision", "Matplotlib", "Seaborn"] },
        { label: "Tools", items: ["Git", "GitHub", "Linux", "MySQL", "MongoDB", "Unity"] },
      ],
    },
    {
      id: "languages",
      label: "Languages",
      entries: [
        { id: "lang-az", title: "Azerbaijani", detail: "Native" },
        { id: "lang-en", title: "English", detail: "B2" },
      ],
    },
  ],
};

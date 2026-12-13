// Syllabus and exam-pattern guides for the exams practised in ExamPrep.
//
// What is stored here is curated text, so every guide says how far it can be trusted:
//   confidence "checked"    - the pattern was compared against several published sources in Dec 2026.
//   confidence "indicative" - a typical pattern; boards change marks, timings and negative marking between
//                             notifications, so the official notification always wins.
// Exams without a curated guide (or whose topics are not listed here) fall back to the topics that exist in
// ExamPrep's own question bank (see buildGuideView), so every active exam always has a guide page.

const SECTION = (name, questions, marks) => ({ name, questions, marks });
const SUBJECT = (subject, topics) => ({ subject, topics });

// ---- shared topic lists -------------------------------------------------------------------------------
const QUANT = ["Number system", "Simplification & approximation", "Percentage", "Ratio & proportion", "Average", "Profit, loss & discount", "Simple & compound interest", "Time & work", "Time, speed & distance", "Mixture & alligation", "Mensuration", "Basic algebra", "Data interpretation"];
const QUANT_CLASS10 = ["Number system", "BODMAS & simplification", "Fractions & decimals", "LCM & HCF", "Percentage", "Ratio & proportion", "Average", "Profit & loss", "Simple interest", "Time & work", "Time, speed & distance", "Mensuration", "Algebra (basic)", "Geometry (basic)", "Trigonometry (basic)", "Statistics"];
const REASONING = ["Analogy & classification", "Number & letter series", "Coding–decoding", "Blood relations", "Direction sense", "Ranking & order", "Syllogism", "Venn diagrams", "Seating arrangement & puzzles", "Statement & conclusions", "Non-verbal reasoning"];
const ENGLISH = ["Reading comprehension", "Cloze test", "Error spotting", "Sentence improvement", "Fill in the blanks", "Para jumbles", "Synonyms & antonyms", "Idioms & phrases", "One-word substitution"];
const GA = ["Indian polity & constitution", "Indian history & freedom movement", "Indian & world geography", "Indian economy basics", "General science", "Static GK (books, awards, sports, important days)", "Current affairs (last 6–12 months)"];
const SCIENCE_10 = ["Physics: motion, force, work-energy, light, electricity, magnetism", "Chemistry: matter, acids-bases-salts, metals & non-metals, carbon compounds", "Biology: cell, human body, nutrition, diseases, ecology", "Everyday science & environment"];

// ---- curated guides, keyed by exam slug -------------------------------------------------------------------
export const GUIDES = {
  "mpesb-police-constable-2026": {
    level: "8th standard questions; 10th pass eligibility",
    confidence: "checked",
    official: {
      stage: "Written test (CBT)", mode: "Computer-based, Hindi & English", questions: 100, marks: 100, duration: 120,
      negative: "No negative marking",
      sections: [SECTION("General Knowledge & Reasoning", 40, 40), SECTION("Intellectual Ability & Mental Aptitude", 30, 30), SECTION("Science & Simple Arithmetic", 30, 30)],
      note: "Written marks count towards merit together with the physical test; Radio Constable posts have an extra technical paper."
    },
    syllabus: [
      SUBJECT("General Knowledge & Reasoning", ["Madhya Pradesh: history, geography, culture, economy, polity", "India: history, geography, polity, economy basics", "Current affairs, sports, awards, important days", "Reasoning: series, analogy, coding–decoding, direction, blood relations"]),
      SUBJECT("Intellectual Ability & Mental Aptitude", ["Logical & analytical reasoning", "Puzzles, patterns & non-verbal reasoning", "Decision making & problem solving", "Data sufficiency & basic data interpretation"]),
      SUBJECT("Science & Simple Arithmetic", ["Class 8 level physics, chemistry & biology", "Everyday science & health", "Percentage, ratio, average, profit & loss", "Simple interest, time & work, speed–time–distance", "LCM, HCF & number system"])
    ],
    skip: ["Class 9–12 level science and maths: questions are at 8th standard level", "Optional or technical subjects (only for the Radio Constable technical paper)", "English literature and advanced grammar (the paper is bilingual but not an English test)"]
  },

  "ssc-cgl-2026": {
    level: "Graduate", confidence: "indicative",
    official: { stage: "Tier-I (CBT)", mode: "Computer-based", questions: 100, marks: 200, duration: 60, negative: "−0.50 per wrong answer (2 marks per question)",
      sections: [SECTION("General Intelligence & Reasoning", 25, 50), SECTION("General Awareness", 25, 50), SECTION("Quantitative Aptitude", 25, 50), SECTION("English Comprehension", 25, 50)],
      note: "Later tiers (and post-specific papers such as Statistics or Finance & Economics) follow Tier-I; check the notification for the current stages." },
    syllabus: [SUBJECT("General Intelligence & Reasoning", REASONING), SUBJECT("General Awareness", GA), SUBJECT("Quantitative Aptitude", QUANT), SUBJECT("English Comprehension", ENGLISH)],
    skip: ["Tier-I has no optional or technical subject", "Statistics and Finance & Economics papers apply only to specific posts in a later tier"]
  },
  "ssc-chsl-2026": {
    level: "12th pass", confidence: "indicative",
    official: { stage: "Tier-I (CBT)", mode: "Computer-based", questions: 100, marks: 200, duration: 60, negative: "−0.50 per wrong answer (2 marks per question)",
      sections: [SECTION("English Language", 25, 50), SECTION("General Intelligence", 25, 50), SECTION("Quantitative Aptitude", 25, 50), SECTION("General Awareness", 25, 50)],
      note: "A descriptive paper and/or skill or typing test comes after Tier-I, depending on the post." },
    syllabus: [SUBJECT("English Language", ENGLISH), SUBJECT("General Intelligence", REASONING), SUBJECT("Quantitative Aptitude", QUANT_CLASS10), SUBJECT("General Awareness", GA)],
    skip: ["Descriptive writing and typing are not part of Tier-I", "Maths beyond 10th level"]
  },
  "ssc-mts-2026": {
    level: "10th pass", confidence: "indicative",
    official: { stage: "Computer-based exam", mode: "Computer-based", questions: null, marks: null, duration: null, negative: "Negative marking applies; the marks and timing differ between notifications",
      sections: [SECTION("Numerical & Mathematical Ability", null, null), SECTION("Reasoning Ability & Problem Solving", null, null), SECTION("General Awareness", null, null), SECTION("English Language & Comprehension", null, null)],
      note: "Havaldar posts (CBIC / CBN) also have physical efficiency and standard tests." },
    syllabus: [SUBJECT("Numerical & Mathematical Ability", QUANT_CLASS10), SUBJECT("Reasoning Ability & Problem Solving", REASONING), SUBJECT("General Awareness", GA), SUBJECT("English Language & Comprehension", ENGLISH)],
    skip: ["No descriptive paper", "Maths beyond 10th level"]
  },
  "ssc-gd-constable-2026": {
    level: "10th pass", confidence: "indicative",
    official: { stage: "Computer-based exam", mode: "Computer-based, Hindi / English and regional languages", questions: 80, marks: 160, duration: 60, negative: "Negative marking applies (check the notification for the exact deduction)",
      sections: [SECTION("General Intelligence & Reasoning", 20, 40), SECTION("General Knowledge & General Awareness", 20, 40), SECTION("Elementary Mathematics", 20, 40), SECTION("English / Hindi", 20, 40)],
      note: "Physical Efficiency Test, Physical Standard Test and medical follow the written exam." },
    syllabus: [SUBJECT("General Intelligence & Reasoning", REASONING), SUBJECT("General Knowledge & General Awareness", GA), SUBJECT("Elementary Mathematics", QUANT_CLASS10), SUBJECT("English / Hindi", ["Reading comprehension", "Error spotting & sentence correction", "Fill in the blanks", "Synonyms & antonyms", "Idioms & phrases", "Hindi: vyakaran, paryayvachi, muhavare"])],
    skip: ["Maths beyond 10th level", "Technical or optional subjects"]
  },
  "ssc-general": null,

  "rrb-group-d-2025": {
    level: "10th pass / ITI", confidence: "indicative",
    official: { stage: "CBT", mode: "Computer-based", questions: 100, marks: 100, duration: 90, negative: "−1/3 per wrong answer",
      sections: [SECTION("Mathematics", 25, 25), SECTION("General Intelligence & Reasoning", 30, 30), SECTION("General Science", 25, 25), SECTION("General Awareness & Current Affairs", 20, 20)],
      note: "Physical Efficiency Test and document verification follow the CBT." },
    syllabus: [SUBJECT("Mathematics", QUANT_CLASS10), SUBJECT("General Intelligence & Reasoning", REASONING), SUBJECT("General Science", SCIENCE_10), SUBJECT("General Awareness & Current Affairs", GA)],
    skip: ["Science and maths of class 11–12 are not needed: questions are up to 10th standard", "Trade (ITI) subjects are not tested in the CBT"]
  },
  "rrb-ntpc-graduate-2025": {
    level: "Graduate", confidence: "indicative",
    official: { stage: "CBT-1", mode: "Computer-based", questions: 100, marks: 100, duration: 90, negative: "−1/3 per wrong answer",
      sections: [SECTION("Mathematics", 30, 30), SECTION("General Intelligence & Reasoning", 30, 30), SECTION("General Awareness", 40, 40)],
      note: "CBT-2 follows (about 120 questions in 90 minutes), then a typing or aptitude test for some posts." },
    syllabus: [SUBJECT("Mathematics", QUANT), SUBJECT("General Intelligence & Reasoning", REASONING), SUBJECT("General Awareness", GA)],
    skip: ["No English section in CBT-1", "Technical subjects are not tested"]
  },
  "rrb-ntpc-undergraduate-2025": {
    level: "12th pass", confidence: "indicative",
    official: { stage: "CBT-1", mode: "Computer-based", questions: 100, marks: 100, duration: 90, negative: "−1/3 per wrong answer",
      sections: [SECTION("Mathematics", 30, 30), SECTION("General Intelligence & Reasoning", 30, 30), SECTION("General Awareness", 40, 40)],
      note: "CBT-2 and a typing / computer-based skill test follow for clerical posts." },
    syllabus: [SUBJECT("Mathematics", QUANT_CLASS10), SUBJECT("General Intelligence & Reasoning", REASONING), SUBJECT("General Awareness", GA)],
    skip: ["No English section in CBT-1", "Maths beyond 10th level"]
  },
  "rrb-section-controller-2025": {
    level: "Graduate", confidence: "indicative",
    official: { stage: "CBT-1 / CBT-2, then aptitude test", mode: "Computer-based", questions: 100, marks: 100, duration: 90, negative: "−1/3 per wrong answer",
      sections: [SECTION("Mathematics", 30, 30), SECTION("General Intelligence & Reasoning", 30, 30), SECTION("General Awareness", 40, 40)],
      note: "Follows the graduate NTPC style. A computer-based aptitude test for the post comes after the CBTs." },
    syllabus: [SUBJECT("Mathematics", QUANT), SUBJECT("General Intelligence & Reasoning", REASONING), SUBJECT("General Awareness", GA)],
    skip: ["Technical subjects are not tested"]
  },
  "rrb-alp-2026": {
    level: "10th pass + ITI / diploma", confidence: "indicative",
    official: { stage: "CBT-1", mode: "Computer-based", questions: 75, marks: 75, duration: 60, negative: "−1/3 per wrong answer",
      sections: [SECTION("Mathematics", 20, 20), SECTION("General Intelligence & Reasoning", 25, 25), SECTION("Basic Science & Engineering", 20, 20), SECTION("General Awareness & Current Affairs", 10, 10)],
      note: "CBT-2 (Part A common, Part B trade subject) and a computer-based aptitude test follow." },
    syllabus: [SUBJECT("Mathematics", QUANT_CLASS10), SUBJECT("General Intelligence & Reasoning", REASONING), SUBJECT("Basic Science & Engineering", SCIENCE_10), SUBJECT("General Awareness & Current Affairs", GA)],
    skip: ["Trade (ITI) subject questions come only in CBT-2 Part B", "Maths and science beyond 10th level in CBT-1"]
  },
  "rrb-je-2025": {
    level: "Diploma / degree in engineering", confidence: "indicative",
    official: { stage: "CBT-1", mode: "Computer-based", questions: 100, marks: 100, duration: 90, negative: "−1/3 per wrong answer",
      sections: [SECTION("Mathematics", 30, 30), SECTION("General Intelligence & Reasoning", 25, 25), SECTION("General Awareness", 15, 15), SECTION("General Science", 30, 30)],
      note: "CBT-2 (about 150 questions, 120 minutes) has General Awareness, Physics & Chemistry, Computers, Environment and 100 technical questions." },
    syllabus: [SUBJECT("Mathematics", QUANT_CLASS10), SUBJECT("General Intelligence & Reasoning", REASONING), SUBJECT("General Awareness", GA), SUBJECT("General Science", SCIENCE_10)],
    skip: ["Engineering (technical) subjects are tested only in CBT-2", "No English section"]
  },
  "rrb-technician-2025": {
    level: "10th pass + ITI / diploma", confidence: "indicative",
    official: { stage: "CBT", mode: "Computer-based", questions: null, marks: null, duration: null, negative: "−1/3 per wrong answer (typical for RRB CBTs)",
      sections: [SECTION("Mathematics", null, null), SECTION("General Intelligence & Reasoning", null, null), SECTION("Basic Science & Engineering", null, null), SECTION("General Awareness", null, null)],
      note: "The question split differs between Technician Grade I (Signal) and Grade III; read the notification." },
    syllabus: [SUBJECT("Mathematics", QUANT_CLASS10), SUBJECT("General Intelligence & Reasoning", REASONING), SUBJECT("Basic Science & Engineering", SCIENCE_10), SUBJECT("General Awareness", GA)],
    skip: ["Trade-specific questions depend on the post; confirm in the notification"]
  },
  "rrb-paramedical-2025": {
    level: "Nursing / pharmacy / lab / health qualification", confidence: "indicative",
    official: { stage: "CBT", mode: "Computer-based", questions: 100, marks: 100, duration: 90, negative: "−1/3 per wrong answer",
      sections: [SECTION("Professional Ability (post-specific)", 70, 70), SECTION("General Awareness", 10, 10), SECTION("General Arithmetic, Intelligence & Reasoning, General Science", 20, 20)],
      note: "Most of the paper tests the professional subject of the post (staff nurse, pharmacist, lab assistant and so on)." },
    syllabus: [SUBJECT("Professional Ability", ["Subject knowledge of the applied post (nursing / pharmacy / laboratory / radiography / dietetics)", "Patient care, first aid and hospital procedures", "Medicines, equipment and safety basics"]), SUBJECT("General Awareness", GA), SUBJECT("Arithmetic, Reasoning & General Science", ["Basic arithmetic", "Reasoning basics", "Class 10 level general science"])],
    skip: ["Engineering and technical subjects", "Advanced maths"]
  },

  "rpf-constable-2026": {
    level: "10th pass", confidence: "indicative",
    official: { stage: "CBT", mode: "Computer-based", questions: 120, marks: 120, duration: 90, negative: "−1/3 per wrong answer",
      sections: [SECTION("General Awareness", 50, 50), SECTION("Arithmetic", 35, 35), SECTION("General Intelligence & Reasoning", 35, 35)],
      note: "Physical Efficiency Test, Physical Measurement Test and document verification follow the CBT." },
    syllabus: [SUBJECT("General Awareness", GA), SUBJECT("Arithmetic", QUANT_CLASS10), SUBJECT("General Intelligence & Reasoning", REASONING)],
    skip: ["No English section", "Maths beyond 10th level"]
  },
  "rpf-si-2026": {
    level: "Graduate", confidence: "indicative",
    official: { stage: "CBT", mode: "Computer-based", questions: 120, marks: 120, duration: 90, negative: "−1/3 per wrong answer",
      sections: [SECTION("General Awareness", 50, 50), SECTION("Arithmetic", 35, 35), SECTION("General Intelligence & Reasoning", 35, 35)],
      note: "Physical Efficiency Test, Physical Measurement Test and document verification follow the CBT." },
    syllabus: [SUBJECT("General Awareness", GA), SUBJECT("Arithmetic", QUANT_CLASS10), SUBJECT("General Intelligence & Reasoning", REASONING)],
    skip: ["No English section", "Maths beyond 10th level"]
  },

  "sbi-po-2026": bankPrelims("Graduate", "SBI PO", true),
  "ibps-po-mt-2026": bankPrelims("Graduate", "IBPS PO / MT", true),
  "sbi-junior-associate-2026": bankPrelims("Graduate", "SBI Junior Associate (Clerk)", false),
  "ibps-csa-clerk-2026": bankPrelims("Graduate", "IBPS Clerk (CSA)", false),
  "ibps-rrb-2026": {
    level: "Graduate", confidence: "indicative",
    official: { stage: "Preliminary exam (Office Assistant / Officer Scale-I)", mode: "Computer-based", questions: 80, marks: 80, duration: 45, negative: "−0.25 per wrong answer",
      sections: [SECTION("Reasoning", 40, 40), SECTION("Numerical Ability", 40, 40)],
      note: "Mains follows with Reasoning, Numerical Ability, English / Hindi, General Awareness and Computer Knowledge (post-specific); then an interview for officers." },
    syllabus: [SUBJECT("Reasoning", REASONING), SUBJECT("Numerical Ability", QUANT)],
    skip: ["English and General Awareness are not in the Prelims (they are in Mains)"]
  },

  "upsc-civil-services-2026": {
    level: "Graduate", confidence: "indicative",
    official: { stage: "Preliminary exam", mode: "Objective, two papers on the same day", questions: 180, marks: 400, duration: 240, negative: "−1/3 per wrong answer",
      sections: [SECTION("Paper I: General Studies (merit paper)", 100, 200), SECTION("Paper II: CSAT (qualifying, needs 33%)", 80, 200)],
      note: "Each paper is 2 hours. Only Paper I marks decide the Mains cut-off; Paper II is qualifying." },
    syllabus: [
      SUBJECT("Paper I: General Studies", ["Current events of national and international importance", "History of India & the national movement", "Indian & world geography", "Indian polity & governance", "Economic & social development", "Environment, ecology & climate change", "General science"]),
      SUBJECT("Paper II: CSAT", ["Comprehension", "Interpersonal & communication skills", "Logical reasoning & analytical ability", "Decision making & problem solving", "Basic numeracy (class 10 level) & data interpretation"])
    ],
    skip: ["Optional subject is not part of the Prelims (it comes in Mains)", "CSAT marks are not counted in the Prelims merit"]
  },
  "upsc-nda-na-2026": {
    level: "12th pass", confidence: "indicative",
    official: { stage: "Written exam", mode: "Objective, two papers", questions: 270, marks: 900, duration: 300, negative: "−1/3 of the marks of the question",
      sections: [SECTION("Paper I: Mathematics", 120, 300), SECTION("Paper II: General Ability Test (English 50 + General Knowledge 100)", 150, 600)],
      note: "Each paper is 2.5 hours. SSB interview and medical follow." },
    syllabus: [
      SUBJECT("Mathematics (class 11–12)", ["Algebra: sets, complex numbers, quadratic equations, matrices & determinants", "Trigonometry", "Analytical geometry (2D and 3D)", "Differential & integral calculus, differential equations", "Vector algebra", "Statistics & probability"]),
      SUBJECT("General Ability Test: English", ["Grammar & usage", "Vocabulary", "Comprehension", "Cohesion in extended text"]),
      SUBJECT("General Ability Test: General Knowledge", ["Physics, chemistry & general science", "History, freedom movement & culture", "Geography", "Current events"])
    ],
    skip: ["Biology depth beyond General Science", "Optional subjects do not exist in NDA"]
  },
  "upsc-cds-2026": {
    level: "Graduate (OTA) / graduate or equivalent (IMA, INA, AFA)", confidence: "indicative",
    official: { stage: "Written exam", mode: "Objective, 2 hours per paper", questions: null, marks: 300, duration: 360, negative: "−1/3 of the marks of the question",
      sections: [SECTION("English", null, 100), SECTION("General Knowledge", null, 100), SECTION("Elementary Mathematics (IMA / INA / AFA only)", null, 100)],
      note: "OTA candidates take English and General Knowledge only (200 marks)." },
    syllabus: [SUBJECT("English", ENGLISH), SUBJECT("General Knowledge", GA), SUBJECT("Elementary Mathematics", ["Arithmetic: number system, percentage, ratio, time & work, interest", "Algebra basics", "Trigonometry", "Geometry & mensuration", "Statistics"])],
    skip: ["Elementary Mathematics is not part of the OTA exam", "Maths beyond class 10 level"]
  },

  "ctet-2026": {
    level: "Graduate + D.El.Ed / B.Ed", confidence: "indicative",
    official: { stage: "Paper I (classes 1–5) and Paper II (classes 6–8)", mode: "Objective (MCQ)", questions: 150, marks: 150, duration: 150, negative: "No negative marking",
      sections: [SECTION("Child Development & Pedagogy", 30, 30), SECTION("Language I", 30, 30), SECTION("Language II", 30, 30), SECTION("Paper I: Mathematics 30 + EVS 30 / Paper II: Maths & Science or Social Studies 60", 60, 60)],
      note: "Paper I and Paper II can be taken separately or together." },
    syllabus: [
      SUBJECT("Child Development & Pedagogy", ["Development of children, learning and pedagogy", "Inclusive education & children with special needs", "Learning & motivation, teaching–learning process", "Assessment (CCE) basics"]),
      SUBJECT("Language I and Language II", ["Reading comprehension (unseen passages)", "Pedagogy of language development", "Grammar & usage"]),
      SUBJECT("Mathematics", ["Content for the class level", "Pedagogical issues in teaching mathematics"]),
      SUBJECT("Environmental Studies (Paper I)", ["Family, food, shelter, water, travel", "Pedagogy of EVS"]),
      SUBJECT("Science / Social Studies (Paper II)", ["Content for classes 6–8", "Pedagogical issues"])
    ],
    skip: ["There is no negative marking: attempt every question", "Subject depth beyond class 8 level content"]
  },
  "teacher-eligibility-2026": {
    level: "Graduate + teaching qualification", confidence: "indicative",
    official: { stage: "Teacher Eligibility Test (state TET / CTET style)", mode: "Objective (MCQ)", questions: 150, marks: 150, duration: 150, negative: "Usually none; varies by state",
      sections: [SECTION("Child Development & Pedagogy", 30, 30), SECTION("Language I & II", 60, 60), SECTION("Subject papers (Maths / EVS / Science / Social Studies)", 60, 60)],
      note: "State TETs differ in structure; the CTET structure is shown here as the common reference." },
    syllabus: [SUBJECT("Child Development & Pedagogy", ["Child development", "Learning theories", "Inclusive education", "Teaching methods & assessment"]), SUBJECT("Languages", ["Comprehension", "Grammar & usage", "Language pedagogy"]), SUBJECT("Subject content", ["Class-level content of the chosen subject", "Pedagogy of that subject"])],
    skip: ["Confirm the structure for your state's TET before preparing"]
  },
  "ugc-net-2026": {
    level: "Master's degree", confidence: "indicative",
    official: { stage: "Paper I (common for all)", mode: "Computer-based", questions: 50, marks: 100, duration: 60, negative: "No negative marking (2 marks per question)",
      sections: [SECTION("Paper I: Teaching & Research Aptitude", 50, 100)],
      note: "Paper II is your subject paper (100 questions, 120 minutes). Both are taken in one 3-hour sitting." },
    syllabus: [SUBJECT("Paper I", ["Teaching aptitude", "Research aptitude", "Reading comprehension", "Communication", "Mathematical reasoning & aptitude", "Logical reasoning", "Data interpretation", "ICT (information & communication technology)", "People, development & environment", "Higher education system"])],
    skip: ["Subject-specific content belongs to Paper II, not Paper I"]
  },
  "csir-ugc-net-2026": {
    level: "Master's degree in science", confidence: "indicative",
    official: { stage: "Part A (common general aptitude)", mode: "Computer-based", questions: 20, marks: 30, duration: null, negative: "−0.5 per wrong answer (attempt any 15 of 20; 2 marks each)",
      sections: [SECTION("Part A: General Aptitude (attempt 15 of 20)", 20, 30)],
      note: "Parts B and C are subject papers for your science stream (life, chemical, physical, earth or mathematical sciences)." },
    syllabus: [SUBJECT("Part A: General Aptitude", ["Logical reasoning", "Graphical analysis", "Analytical & numerical ability", "Quantitative comparison", "Series formation", "Puzzles", "Data interpretation"])],
    skip: ["Subject-specific science content belongs to Parts B and C"]
  },
  "cuet-ug-2026": {
    level: "12th pass", confidence: "indicative",
    official: { stage: "General Test (a domain subject test is separate)", mode: "Computer-based", questions: 50, marks: 250, duration: 60, negative: "+5 for correct, −1 for wrong in the 2024 pattern",
      sections: [SECTION("General Test: General knowledge, current affairs, mental ability, numerical ability, quantitative & logical reasoning", 50, 250)],
      note: "The pattern is revised by NTA each year; check the current information bulletin." },
    syllabus: [SUBJECT("General Test", ["General knowledge & current affairs", "General mental ability", "Numerical ability (up to class 8 maths)", "Quantitative reasoning", "Logical & analytical reasoning", "Basic arithmetic & data interpretation"])],
    skip: ["Domain-subject syllabus (your class 12 subjects) is a separate paper", "Maths beyond class 8 level in the General Test"]
  },
  "jee-main-2026": {
    level: "12th (PCM)", confidence: "checked",
    official: { stage: "Paper 1 (B.E. / B.Tech)", mode: "Computer-based", questions: 75, marks: 300, duration: 180, negative: "+4 for correct, −1 for wrong, in both MCQs and numerical-value questions (most 2026 sources agree; confirm in the NTA bulletin)",
      sections: [SECTION("Physics (20 MCQ + 5 numerical)", 25, 100), SECTION("Chemistry (20 MCQ + 5 numerical)", 25, 100), SECTION("Mathematics (20 MCQ + 5 numerical)", 25, 100)],
      note: "Since 2025 all questions are compulsory: there is no choice among the five numerical questions in each subject. B.Arch / B.Planning (Paper 2) add a drawing test or planning questions." },
    syllabus: [
      SUBJECT("Physics", ["Mechanics & properties of matter", "Thermodynamics & kinetic theory", "Oscillations & waves", "Electrostatics & current electricity", "Magnetism & electromagnetic induction", "Optics", "Modern physics, semiconductors & experimental skills"]),
      SUBJECT("Chemistry", ["Physical: mole concept, thermodynamics, equilibrium, kinetics, electrochemistry", "Inorganic: periodic table, chemical bonding, p-, d- & f-block, coordination compounds", "Organic: nomenclature, reaction mechanisms, functional groups, biomolecules"]),
      SUBJECT("Mathematics", ["Algebra: complex numbers, quadratic equations, sequences, permutations, binomial theorem", "Matrices & determinants", "Calculus: limits, differentiation, integration, differential equations", "Coordinate geometry", "Vector algebra & 3D geometry", "Trigonometry", "Probability & statistics"])
    ],
    skip: ["Biology is not part of JEE Main", "Topics removed from the NCERT-based reduced syllabus (confirm in the NTA syllabus PDF)"]
  },
  "neet-ug-2026": {
    level: "12th (PCB)", confidence: "checked",
    official: { stage: "NEET (UG)", mode: "Pen-and-paper (OMR)", questions: 180, marks: 720, duration: 180, negative: "+4 for correct; the penalty for wrong answers is stated in the NTA brochure (published sources disagree, so verify it there)",
      sections: [SECTION("Physics", 45, 180), SECTION("Chemistry", 45, 180), SECTION("Botany", 45, 180), SECTION("Zoology", 45, 180)],
      note: "All 180 questions are compulsory (the optional Section B was removed). NTA announced extra time for the 2026 re-exam, so check the timing in the brochure." },
    syllabus: [
      SUBJECT("Physics", ["Mechanics, gravitation & properties of matter", "Thermodynamics & kinetic theory", "Oscillations & waves", "Electrostatics, current electricity & magnetism", "Optics", "Modern physics & electronic devices"]),
      SUBJECT("Chemistry", ["Physical chemistry (mole concept, equilibrium, kinetics, electrochemistry)", "Inorganic chemistry (periodicity, bonding, p-, d- & f-block)", "Organic chemistry (general organic chemistry, reactions, biomolecules)"]),
      SUBJECT("Botany", ["Cell structure & division", "Plant physiology & morphology", "Reproduction in plants", "Genetics & molecular biology", "Ecology & environment"]),
      SUBJECT("Zoology", ["Human physiology", "Animal diversity & structural organisation", "Human reproduction", "Evolution, health & disease", "Biotechnology"])
    ],
    skip: ["Mathematics is not part of NEET", "The syllabus follows NCERT class 11–12; topics outside the NTA syllabus PDF are not asked"]
  },

  "mppsc-state-service-2026": {
    level: "Graduate", confidence: "indicative",
    official: { stage: "Preliminary exam", mode: "Objective, two papers", questions: null, marks: 400, duration: 240, negative: "Negative marking applies as per the notification",
      sections: [SECTION("Paper I: General Studies (merit paper)", null, 200), SECTION("Paper II: Aptitude test / CSAT (qualifying)", null, 200)],
      note: "Paper II is qualifying (33%)." },
    syllabus: [
      SUBJECT("Paper I: General Studies", ["History of India and Madhya Pradesh", "Geography of India and Madhya Pradesh", "Indian polity & governance", "Economy and development (India & MP)", "Science & technology", "Environment & ecology", "MP culture, art and tribes", "Current affairs"]),
      SUBJECT("Paper II: Aptitude", ["Comprehension (Hindi and English)", "Logical reasoning & analytical ability", "Decision making", "Basic numeracy & data interpretation"])
    ],
    skip: ["Optional subjects belong to Mains, not Prelims", "Paper II marks are qualifying only"]
  }
};

// MPESB exams share one fallback guide: the topics come from the practice bank (see buildGuideView).
const MPESB_GENERIC = {
  level: "Varies by post (see the notification)", confidence: "indicative",
  official: { stage: "Written test (usually computer-based)", mode: "Objective (MCQ), Hindi & English", questions: null, marks: null, duration: null, negative: "Check the notification (many MPESB papers have no negative marking, some use 0.25)",
    sections: [], note: "MPESB publishes the exact syllabus, marks and timing for each post in its notification PDF." },
  syllabus: null,
  skip: ["Topics outside the notification's syllabus; read the official PDF to confirm what is excluded"]
};

function bankPrelims(level, label, hasMainsAwareness) {
  return {
    level, confidence: "indicative",
    official: { stage: "Preliminary exam", mode: "Computer-based, each section timed separately", questions: 100, marks: 100, duration: 60, negative: "−0.25 per wrong answer",
      sections: [SECTION("English Language", 30, 30), SECTION("Numerical / Quantitative Aptitude", 35, 35), SECTION("Reasoning Ability", 35, 35)],
      note: hasMainsAwareness ? "Mains follows (Reasoning & Computer Aptitude, Data Analysis, General / Economy / Banking Awareness, English) with a descriptive paper; then GD/interview." : "Mains follows with General / Financial Awareness, English, Quantitative Aptitude and Reasoning & Computer Aptitude." },
    syllabus: [SUBJECT("English Language", ENGLISH), SUBJECT("Quantitative Aptitude", QUANT), SUBJECT("Reasoning Ability", REASONING)],
    skip: [`General / Banking Awareness is not in the ${label} Prelims (it comes in Mains)`, "Computer knowledge is a Mains topic, not Prelims"]
  };
}

export const FAMILIES = [
  { id: "ssc", title: "SSC", test: (slug) => slug.startsWith("ssc-") },
  { id: "railways", title: "Railways (RRB, RPF)", test: (slug) => slug.startsWith("rrb-") || slug.startsWith("rpf-") },
  { id: "banking", title: "Banking (SBI, IBPS)", test: (slug) => slug.startsWith("sbi-") || slug.startsWith("ibps-") },
  { id: "upsc", title: "UPSC & Defence", test: (slug) => slug.startsWith("upsc-") },
  { id: "teaching", title: "Teaching & Research", test: (slug) => ["ctet-2026", "teacher-eligibility-2026", "ugc-net-2026", "csir-ugc-net-2026"].includes(slug) },
  { id: "entrance", title: "Entrance exams", test: (slug) => ["jee-main-2026", "neet-ug-2026", "cuet-ug-2026"].includes(slug) },
  { id: "mp", title: "Madhya Pradesh (MPESB, MPPSC)", test: () => true }
];

export function familyOf(slug) {
  return FAMILIES.find((family) => family.test(String(slug))) || FAMILIES[FAMILIES.length - 1];
}

// Official portals; the first three are also stored in the exam_sources table.
const BOARD_LINKS = {
  ssc: [{ label: "SSC official website", url: "https://ssc.gov.in/" }],
  railways: [{ label: "Railway Recruitment Boards", url: "https://www.rrbcdg.gov.in/" }],
  mpesb: [{ label: "MPESB official website", url: "https://esb.mp.gov.in/" }],
  ibps: [{ label: "IBPS official website", url: "https://www.ibps.in/index.html" }],
  sbi: [{ label: "SBI careers", url: "https://sbi.co.in/web/careers/current-openings" }],
  upsc: [{ label: "UPSC official website", url: "https://upsc.gov.in/" }],
  ctet: [{ label: "CTET official website", url: "https://ctet.nic.in/" }],
  jee: [{ label: "JEE Main (NTA)", url: "https://jeemain.nta.nic.in/" }],
  neet: [{ label: "NEET UG (NTA)", url: "https://neet.nta.nic.in/" }],
  cuet: [{ label: "CUET UG (NTA)", url: "https://cuet.nta.nic.in/" }],
  ugcnet: [{ label: "UGC NET (NTA)", url: "https://ugcnet.nta.ac.in/" }],
  csirnet: [{ label: "CSIR NET (NTA)", url: "https://csirnet.nta.nic.in/" }],
  mppsc: [{ label: "MPPSC official website", url: "https://mppsc.mp.gov.in/" }]
};

export function officialLinksFor(slug) {
  const s = String(slug);
  if (s.startsWith("ssc-")) return BOARD_LINKS.ssc;
  if (s.startsWith("rrb-") || s.startsWith("rpf-")) return BOARD_LINKS.railways;
  if (s.startsWith("sbi-")) return BOARD_LINKS.sbi;
  if (s.startsWith("ibps-")) return BOARD_LINKS.ibps;
  if (s.startsWith("upsc-")) return BOARD_LINKS.upsc;
  if (s === "ctet-2026" || s === "teacher-eligibility-2026") return BOARD_LINKS.ctet;
  if (s === "ugc-net-2026") return BOARD_LINKS.ugcnet;
  if (s === "csir-ugc-net-2026") return BOARD_LINKS.csirnet;
  if (s === "jee-main-2026") return BOARD_LINKS.jee;
  if (s === "neet-ug-2026") return BOARD_LINKS.neet;
  if (s === "cuet-ug-2026") return BOARD_LINKS.cuet;
  if (s === "mppsc-state-service-2026") return BOARD_LINKS.mppsc;
  return BOARD_LINKS.mpesb;
}

export function getGuide(slug) {
  const key = String(slug);
  if (Object.hasOwn(GUIDES, key) && GUIDES[key]) return GUIDES[key];
  if (key === "ssc-general") return GUIDES["ssc-cgl-2026"];
  return null;
}

export function summarizeOfficial(official) {
  if (!official) return "";
  const parts = [];
  if (official.questions) parts.push(`${official.questions} questions`);
  if (official.marks) parts.push(`${official.marks} marks`);
  if (official.duration) parts.push(`${official.duration} min`);
  return parts.join(" · ");
}

// coverage: [{ subject, count, topics: [{ topic, count }] }] from the question bank (may be empty)
export function syllabusFromCoverage(coverage, maxTopics = 12) {
  return (coverage || [])
    .filter((entry) => entry && entry.subject)
    .map((entry) => SUBJECT(entry.subject, (entry.topics || []).map((t) => t.topic).filter(Boolean).slice(0, maxTopics)))
    .filter((entry) => entry.topics.length);
}

// rows: [{ subject, topic }] from the question bank -> subjects with counts and topics, biggest first
export function summarizeCoverage(rows) {
  const subjects = new Map();
  for (const row of rows || []) {
    const subject = String(row?.subject || "").trim();
    if (!subject) continue;
    const entry = subjects.get(subject) || { subject, count: 0, topics: new Map() };
    entry.count += 1;
    const topic = String(row?.topic || "").trim();
    if (topic) entry.topics.set(topic, (entry.topics.get(topic) || 0) + 1);
    subjects.set(subject, entry);
  }
  return [...subjects.values()]
    .map((entry) => ({
      subject: entry.subject,
      count: entry.count,
      topics: [...entry.topics].map(([topic, count]) => ({ topic, count })).sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic))
    }))
    .sort((a, b) => b.count - a.count || a.subject.localeCompare(b.subject));
}

export function buildGuideView({ exam, coverage = [], guide = getGuide(exam?.slug) }) {
  const curated = Boolean(guide);
  const base = guide || MPESB_GENERIC;
  const derivedSyllabus = syllabusFromCoverage(coverage);
  const syllabus = base.syllabus || derivedSyllabus;
  return {
    slug: exam.slug,
    name: exam.name,
    family: familyOf(exam.slug),
    curated,
    confidence: curated ? base.confidence : "indicative",
    level: base.level,
    official: base.official,
    syllabus,
    syllabusSource: base.syllabus ? "guide" : (derivedSyllabus.length ? "bank" : "none"),
    skip: base.skip || [],
    appConfig: {
      questions: Number(exam.total_questions) || null,
      duration: Number(exam.duration_minutes) || null,
      marksPerQuestion: exam.marks_per_question === undefined ? null : Number(exam.marks_per_question),
      negative: exam.negative_marks === undefined ? null : Number(exam.negative_marks)
    },
    coverage: (coverage || []).map((entry) => ({ subject: entry.subject, count: entry.count })),
    links: officialLinksFor(exam.slug)
  };
}

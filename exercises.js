// The starter exercise bank and its icons.
// Each icon is drawn on a 100 x 100 square:
//   head: where the head goes, body: the person, gear: equipment lines, plates: round weights [x, y, size]
const PARTS = ['Abs', 'Back', 'Biceps', 'Cardio', 'Chest', 'Legs', 'Shoulders', 'Triceps'];

const dumbbell = (x, y) => `M${x - 8} ${y}H${x + 8}M${x - 8} ${y - 5}V${y + 5}M${x + 8} ${y - 5}V${y + 5}`;
const dumbbellUp = (x, y) => `M${x} ${y - 8}V${y + 8}M${x - 5} ${y - 8}H${x + 5}M${x - 5} ${y + 8}H${x + 5}`;
const FLOOR = 'M8 94H92';
const STAND = 'M50 28V60M40 92L50 60L60 92';
const SEATED_FRONT = 'M34 92V72L50 68L66 72V92';
const STOOL = 'M40 77H60M50 77V92';
const FLAT_BENCH = 'M20 67H70M28 67V92M62 67V92';
const LYING = 'M28 58H60L76 62V92';
const INCLINE = 'M20 44L46 74H66M46 74V92';
const INCLINE_BODY = 'M30 42L52 66L72 64L76 92';

const BANK = [
  // Cardio: only minutes and notes
  { id: 'cardio-cycling', name: 'Cycling', part: 'Cardio', reps: 'Minutes' },
  { id: 'cardio-dancing', name: 'Dancing', part: 'Cardio', reps: 'Minutes' },
  { id: 'cardio-elliptical', name: 'Elliptical', part: 'Cardio', reps: 'Minutes' },
  { id: 'cardio-hiking', name: 'Hiking', part: 'Cardio', reps: 'Minutes' },
  { id: 'cardio-incline-walk', name: 'Incline Walk', part: 'Cardio', reps: 'Minutes' },
  { id: 'cardio-jump-rope', name: 'Jump Rope', part: 'Cardio', reps: 'Minutes' },
  { id: 'cardio-rowing-machine', name: 'Rowing Machine', part: 'Cardio', reps: 'Minutes' },
  { id: 'cardio-running', name: 'Running', part: 'Cardio', reps: 'Minutes' },
  { id: 'cardio-stair-climber', name: 'Stair Climber', part: 'Cardio', reps: 'Minutes' },
  { id: 'cardio-stationary-bike', name: 'Stationary Bike', part: 'Cardio', reps: 'Minutes' },
  { id: 'cardio-swimming', name: 'Swimming', part: 'Cardio', reps: 'Minutes' },
  { id: 'cardio-walking', name: 'Walking', part: 'Cardio', reps: 'Minutes' },
  // Abs
  { id: 'crunches', name: 'Crunches', part: 'Abs', head: [28, 53], body: 'M54 86Q38 84 30 67L52 60M54 86L68 62L80 88', gear: FLOOR },
  { id: 'leg-raises', name: 'Leg Raises', part: 'Abs', head: [14, 82], body: 'M25 85H54L74 42', gear: FLOOR },
  { id: 'plank', name: 'Plank', part: 'Abs', reps: 'Seconds', head: [17, 56], body: 'M14 87H28V64L58 73L88 87', gear: FLOOR },
  // Back
  { id: 'assisted-chin-up', name: 'Assisted Chin Up', part: 'Back', head: [50, 26], body: 'M42 12L36 32L50 40L64 32L58 12M50 40V64M43 80L50 64L57 80', gear: 'M20 12H80M32 85H68M50 85V95' },
  { id: 'assisted-pull-up', name: 'Assisted Pull Up', part: 'Back', head: [50, 26], body: 'M22 12L28 34L50 40L72 34L78 12M50 40V64M43 80L50 64L57 80', gear: 'M10 12H90M32 85H68M50 85V95' },
  { id: 'barbell-row', name: 'Barbell Row', part: 'Back', head: [74, 28], body: 'M64 36L34 48L46 68L38 92M64 36L52 48L62 60', plates: [[62, 62, 10]] },
  { id: 'cable-row', name: 'Cable Row', part: 'Back', head: [34, 26], body: 'M34 38V68L54 60L70 74M34 42L26 56L46 54', gear: 'M46 54H88M88 20V92M20 75H46M33 75V92M74 62V84' },
  { id: 'chin-up', name: 'Chin Up', part: 'Back', head: [50, 26], body: 'M42 12L36 32L50 40L64 32L58 12M50 40V66M43 92L50 66L57 92', gear: 'M20 12H80' },
  { id: 'deadlift', name: 'Deadlift', part: 'Back', head: [66, 27], body: 'M56 37L32 58L50 70L44 92M56 37V72', gear: FLOOR, plates: [[58, 80, 12]] },
  { id: 'dumbbell-row', name: 'Dumbbell Row', part: 'Back', head: [20, 32], body: 'M32 40L72 44L76 68L72 92M32 40L22 60M36 41L58 28V56', gear: 'M8 66H36M14 66V92M30 66V92' + dumbbell(58, 62) },
  { id: 'hyperextensions', name: 'Hyperextensions', part: 'Back', head: [84, 30], body: 'M20 84L75 39M70 43L62 58', gear: 'M38 79L56 65M48 73V94M32 94H66M12 78L24 92' },
  { id: 'pull-up', name: 'Pull Up', part: 'Back', head: [50, 26], body: 'M22 12L28 34L50 40L72 34L78 12M50 40V66M43 92L50 66L57 92', gear: 'M10 12H90' },
  { id: 'pulldowns', name: 'Pulldowns', part: 'Back', head: [50, 31], body: 'M24 17L31 40L50 46L69 40L76 17M50 46V68' + SEATED_FRONT, gear: 'M50 4V17M16 17H84' + STOOL },
  // Biceps
  { id: 'barbell-curl', name: 'Barbell Curl', part: 'Biceps', head: [42, 15], body: 'M42 27V60V92M42 32L45 52L64 42', plates: [[66, 40, 10]] },
  { id: 'concentration-curl', name: 'Concentration Curl', part: 'Biceps', head: [56, 24], body: 'M46 35L28 62L58 63V92M46 36L56 57L74 44', gear: 'M12 69H40M26 69V92', plates: [[76, 42, 8]] },
  { id: 'dumbbell-curl', name: 'Dumbbell Curl', part: 'Biceps', head: [50, 15], body: 'M30 64L31 46L36 30H64L70 50L72 34M50 30V60M40 92L50 60L60 92', gear: dumbbell(28, 67) + dumbbell(74, 31) },
  { id: 'hammer-curl', name: 'Hammer Curl', part: 'Biceps', head: [50, 15], body: 'M30 64L31 46L36 30H64L70 50L72 34M50 30V60M40 92L50 60L60 92', gear: dumbbellUp(28, 67) + dumbbellUp(76, 31) },
  // Chest
  { id: 'bench-press', name: 'Bench Press', part: 'Chest', head: [17, 55], body: LYING + 'M34 58V28', gear: FLAT_BENCH, plates: [[34, 24, 11]] },
  { id: 'cable-crossovers', name: 'Cable Crossovers', part: 'Chest', head: [50, 16], body: STAND + 'M45 62L33 46L50 32L67 46L55 62', gear: 'M8 8V92M92 8V92M8 14L45 62M92 14L55 62' },
  { id: 'dumbbell-flyes', name: 'Dumbbell Flyes', part: 'Chest', head: [50, 48], body: 'M15 32L22 52L38 62H62L78 52L85 32', gear: 'M36 71H64M50 71V92M40 92H60' + dumbbell(15, 26) + dumbbell(85, 26) },
  { id: 'dumbbell-press', name: 'Dumbbell Press', part: 'Chest', head: [17, 55], body: LYING + 'M34 58V28', gear: FLAT_BENCH + dumbbell(34, 24) },
  { id: 'incline-bench-press', name: 'Incline Bench Press', part: 'Chest', head: [23, 31], body: INCLINE_BODY + 'M33 45L48 20', gear: INCLINE, plates: [[49, 18, 11]] },
  { id: 'incline-dumbbell-press', name: 'Incline Dumbbell Press', part: 'Chest', head: [23, 31], body: INCLINE_BODY + 'M33 45L48 22', gear: INCLINE + dumbbell(50, 17) },
  { id: 'chest-press-machine', name: 'Chest Press Machine', part: 'Chest', head: [36, 22], body: 'M35 34V66H56L58 92M35 42L62 44', gear: 'M24 28V74H48M36 74V92M63 32V56M63 44H84V92' },
  { id: 'pec-fly', name: 'Pec Fly', part: 'Chest', head: [50, 26], body: 'M19 32L28 46L50 40L72 46L81 32M50 40V68' + SEATED_FRONT, gear: 'M14 10H86M14 10V48M86 10V48' + STOOL },
  // Legs
  { id: 'front-squat', name: 'Front Squat', part: 'Legs', head: [45, 22], body: 'M44 34L34 64L62 64L54 92M44 36L60 40', gear: FLOOR, plates: [[62, 36, 10]] },
  { id: 'leg-curls', name: 'Leg Curls', part: 'Legs', head: [12, 48], body: 'M23 52H72L80 28M27 53L32 74', gear: 'M14 61H66M22 61V92M56 61V92', plates: [[89, 28, 6]] },
  { id: 'leg-extensions', name: 'Leg Extensions', part: 'Legs', head: [35, 20], body: 'M34 32V62H58L84 50M34 38L46 56', gear: 'M22 28V70H52M36 70V92', plates: [[80, 41, 6]] },
  { id: 'leg-press', name: 'Leg Press', part: 'Legs', head: [14, 42], body: 'M18 54L34 80L48 48L66 44M20 58L36 66', gear: 'M8 58L26 88H44M56 26L78 58M44 92H92L70 46', plates: [[80, 34, 9]] },
  { id: 'lunges', name: 'Lunges', part: 'Legs', head: [46, 17], body: 'M46 29V58L70 64V90M46 58L36 84L16 88M46 34L57 45L48 55', gear: FLOOR },
  { id: 'seated-calf-raises', name: 'Seated Calf Raises', part: 'Legs', head: [30, 19], body: 'M30 31V61L58 58V80L68 86M30 36L50 46', gear: 'M16 68H42M30 68V92M58 92H82', plates: [[59, 47, 8]] },
  { id: 'squat', name: 'Squat', part: 'Legs', head: [57, 23], body: 'M50 35L30 62L60 64L52 92', gear: FLOOR, plates: [[45, 35, 11]] },
  { id: 'straight-leg-deadlift', name: 'Straight Leg Deadlift', part: 'Legs', head: [77, 40], body: 'M66 44L34 42L40 92M66 44L62 70', plates: [[62, 74, 10]] },
  { id: 'hip-thrust', name: 'Hip Thrust', part: 'Legs', head: [14, 48], body: 'M26 56H78V90H86M30 56L50 48', gear: 'M8 64H32M14 64V92M26 64V92', plates: [[56, 46, 10]] },
  { id: 'bulgarian-split-squat', name: 'Bulgarian Split Squat', part: 'Legs', head: [46, 17], body: 'M46 29V56L70 62V90M46 56L36 82L16 64M46 34L57 44L48 54', gear: 'M4 72H26M15 72V92' },
  { id: 'glute-kickback', name: 'Glute Kickback', part: 'Legs', head: [64, 18], body: 'M58 30L46 56L50 74L48 92M46 56L16 64M58 34L82 42', gear: 'M86 10V92M86 88L16 64' },
  { id: 'hip-abduction', name: 'Hip Abduction', part: 'Legs', head: [50, 18], body: 'M50 30V62M22 90L25 64L50 62L75 64L78 90M42 58L36 46L50 34L64 46L58 58', gear: 'M14 52V76M86 52V76M38 70H62M50 70V92' },
  // Shoulders
  { id: 'lateral-raises', name: 'Lateral Raises', part: 'Shoulders', head: [50, 16], body: STAND + 'M16 34L50 31L84 34', gear: dumbbell(14, 39) + dumbbell(86, 39) },
  { id: 'military-press', name: 'Military Press', part: 'Shoulders', head: [50, 32], body: 'M30 15V38L50 45L70 38V15M50 45V66M41 94L50 66L59 94', gear: 'M8 14H92M16 5V23M84 5V23' },
  { id: 'shoulder-press', name: 'Shoulder Press', part: 'Shoulders', head: [50, 30], body: 'M27 22V42L50 44L73 42V22M50 44V68' + SEATED_FRONT, gear: STOOL + dumbbell(27, 16) + dumbbell(73, 16) },
  { id: 'cable-lateral-raise', name: 'Cable Lateral Raise', part: 'Shoulders', head: [50, 16], body: STAND + 'M86 34L50 31L38 44L44 56', gear: 'M10 8V92M10 86L86 34M86 28V40' },
  { id: 'front-raise', name: 'Front Raise', part: 'Shoulders', head: [38, 15], body: 'M38 27V60V92M38 32H72', plates: [[77, 32, 8]] },
  // Triceps
  { id: 'assisted-dips', name: 'Assisted Dips', part: 'Triceps', head: [50, 15], body: 'M25 49L28 32L50 29L72 32L75 49M50 29V62M43 78L50 62L57 78', gear: 'M16 53H34M66 53H84M22 53V94M78 53V94M36 83H64M50 83V94' },
  { id: 'close-grip-bench-press', name: 'Close Grip Bench Press', part: 'Triceps', head: [50, 54], body: 'M45 24L34 44L38 66H62L66 44L55 24', gear: 'M8 22H92M16 12V32M84 12V32M34 75H66M50 75V92M40 92H60' },
  { id: 'dips', name: 'Dips', part: 'Triceps', head: [50, 15], body: 'M25 49L28 32L50 29L72 32L75 49M50 29V62M43 88L50 62L57 88', gear: 'M16 53H34M66 53H84M22 53V94M78 53V94' },
  { id: 'pushdowns', name: 'Pushdowns', part: 'Triceps', head: [38, 16], body: 'M38 28V60V92M38 33L36 52L56 52', gear: 'M86 92V8H58V52M50 52H66' },
  { id: 'triceps-extensions', name: 'Triceps Extensions', part: 'Triceps', head: [48, 32], body: 'M48 44V66M40 94L48 66L56 94M48 46L62 30L56 10L34 14', gear: dumbbellUp(30, 18) },
  { id: 'reverse-pushdown', name: 'Reverse Pushdown', part: 'Triceps', head: [38, 16], body: 'M38 28V60V92M38 33L38 52L56 68', gear: 'M86 92V8H58V56M58 56L50 68H66Z' }
];

function iconSvg(ex) {
  if (!ex.head) return '';
  const plates = (ex.plates || []).map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="${p[2]}"/>`).join('');
  return `<svg class="icon" viewBox="0 0 100 100" aria-hidden="true">` +
    `<path class="gear" d="${ex.gear || ''}"/>` +
    `<path class="body" d="${ex.body}"/><circle class="head" cx="${ex.head[0]}" cy="${ex.head[1]}" r="7.5"/>` +
    `<g class="plates">${plates}</g></svg>`;
}

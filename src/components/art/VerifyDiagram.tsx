interface VerifyDiagramProps {
  className?: string;
}

const INK = "#171715";
const PINE = "#0E6245";
const TINT = "#ECF6F1";
const RED = "#C8232C";
const PAPER = "#FFFFFF";

/* Clean unslashed zero matching our loaded sans face. */
const FONT = "'Golos Text', -apple-system, sans-serif";

/* One dollar on the scale is 2.8 units, so the jaws really do sit $30 apart. */
const ZERO = 132;
const UNIT = 2.8;
const READING = ZERO + 30 * UNIT;

const SCALE = Array.from({ length: 15 }, (_, i) => ({
  x: ZERO + i * 2 * UNIT,
  major: i % 5 === 0,
}));

/* Typewriter quotes. Leaned together they form the W in public/windfall.svg. */
const quote = (x: number) =>
  `M${x} 68h4.2l-1.2 10.5h-1.8zM${x + 6.4} 68h4.2l-1.2 10.5h-1.8z`;

export function VerifyDiagram({ className }: VerifyDiagramProps) {
  return (
    <svg
      viewBox="0 0 260 130"
      role="img"
      aria-label="A receipt runs through a caliper. $15 with an asterisk is crossed out in red. $30, in quotation marks, fits the jaws exactly."
      className={className}
      fill="none"
      stroke={INK}
      strokeWidth={1.25}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {/* Receipt: folds open as it is drawn toward the jaws */}
      <path d="M6 49.6 20 62v48L6 97.6z" fill={PAPER} />
      <path d="M20 62 50 50v48L20 110z" fill={TINT} />
      <path d="M50 50 104 56v48L50 98z" fill={PAPER} />
      <path
        d="M104 56H246l-3 4 3 4-3 4 3 4-3 4 3 4-3 4 3 4-3 4 3 4-3 4 3 4H104z"
        fill={PAPER}
      />
      <path d={`M${ZERO} 56.6H${READING}V103.4H${ZERO}z`} fill={TINT} stroke="none" />

      <g strokeWidth={1} strokeOpacity={0.4}>
        <path d="M25 72.5 39 66.9M25 80.5 45 72.5M25 88.5 35 84.5M25 96.5 42 89.7" />
      </g>

      <text
        transform="translate(77 86) skewY(6.34)"
        textAnchor="middle"
        fontFamily={FONT}
        fontSize={21}
        fontWeight={500}
        fill={INK}
        stroke="none"
      >
        $15*
      </text>
      <path
        d="M53.5 88.6C66 83.4 82 77.6 101.6 70.4 84 79 68 85.4 54.2 90.6 53 91 52.4 89.1 53.5 88.6z"
        fill={RED}
        stroke={RED}
        strokeWidth={0.8}
      />

      <g fill={PINE} stroke="none">
        <path d={quote(136.6)} />
        <path d={quote(200.8)} />
        <text
          x={174}
          y={89}
          textAnchor="middle"
          fontFamily={FONT}
          fontSize={26}
          fontWeight={600}
        >
          $30
        </text>
      </g>

      {/* Caliper beam and fixed jaw */}
      <path
        d={`M${ZERO} 36H254V20H${ZERO}V7h-2.5L122 20h-8V46c0 20 9 34 13.5 72H${ZERO}z`}
        fill={PAPER}
      />
      <g strokeWidth={0.9}>
        {SCALE.map(({ x, major }) => (
          <path key={x} d={`M${x} 36V${major ? 26.5 : 31.5}`} />
        ))}
      </g>

      {/* Sliding jaw, reading 30 at its inner edge */}
      <path
        d={`M${READING} 118V7h2.5L225 15.5H242V46H234c0 20-9 34-13.5 72z`}
        fill={PAPER}
      />
      <path d="M229 40.5V34M233 40.5V34M237 40.5V34" strokeWidth={1} />
      <circle cx={233} cy={24} r={3} strokeWidth={1} />

      {/* Measuring faces */}
      <path
        d={`M${ZERO} 36.6V118.6M${READING} 36.6V118.6`}
        stroke={PINE}
        strokeWidth={2}
        strokeLinecap="butt"
      />
    </svg>
  );
}

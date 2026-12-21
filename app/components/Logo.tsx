export function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      aria-label="Balaji Telecom logo"
      role="img"
    >
      <ellipse
        cx="50"
        cy="56"
        rx="47"
        ry="17"
        fill="none"
        stroke="#f08a5d"
        strokeWidth="6"
        transform="rotate(-18 50 56)"
      />
      <path
        d="M22 52 L50 26 L78 52 M30 46 V76 H70 V46"
        fill="none"
        stroke="currentColor"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M38 58 a17 17 0 0 1 24 0 M43 65 a9 9 0 0 1 14 0"
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <circle cx="50" cy="71" r="3.6" fill="#f08a5d" />
    </svg>
  );
}
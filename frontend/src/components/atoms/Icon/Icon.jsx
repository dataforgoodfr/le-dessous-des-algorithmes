// Icônes SVG inline
const ICONS = {
  chevron: <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" />,

  // css.gg by Astrit — MIT License — https://github.com/astrit/css.gg/blob/master/LICENSE
  menu: (
    <path
      fill="currentColor"
      d="M22 18.005c0 .55-.446.995-.995.995h-8.01a.995.995 0 0 1 0-1.99h8.01c.55 0 .995.445.995.995M22 12c0 .55-.446.995-.995.995H2.995a.995.995 0 1 1 0-1.99h18.01c.55 0 .995.446.995.995m-.995-5.01a.995.995 0 0 0 0-1.99H8.995a.995.995 0 1 0 0 1.99z"
    />
  ),

  close: (
        <path
          fill="#currentColor"
          d="M6.225 4.811a1 1 0 0 0-1.414 1.414L10.586 12L4.81 17.775a1 1 0 1 0 1.414 1.414L12 13.414l5.775 5.775a1 1 0 0 0 1.414-1.414L13.414 12l5.775-5.775a1 1 0 0 0-1.414-1.414L12 10.586z"
        />
  )
};

export default function Icon({ name, size = 24, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={className}>
      {ICONS[name]}
    </svg>
  );
}
const v = (n) => `rgb(var(--${n}) / <alpha-value>)`;
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: v('bg'), card: v('card'), muted: v('muted'), line: v('line'), fg: v('fg'),
        sub: v('sub'), accent: v('accent'), onaccent: v('onaccent'), up: v('up'), down: v('down'),
      },
      fontFamily: { sans: ['"Fira Sans"', 'system-ui', 'sans-serif'], num: ['"Fira Code"', 'ui-monospace', 'monospace'] },
    },
  },
};

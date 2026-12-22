/** Numbers with fixed-width digits: the pixel font has none, and counters must not jitter. */
export function Digits({ children }: { children: string }) {
  return (
    <span className="digits">
      {Array.from(children, (char, i) => (
        <span key={i} className={char >= '0' && char <= '9' ? 'digit' : undefined}>
          {char}
        </span>
      ))}
    </span>
  );
}

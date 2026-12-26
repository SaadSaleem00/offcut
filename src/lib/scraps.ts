const PAPER = ['#fff', '#ffd23f', '#ff9a78', '#93cdf7', '#f7a8c9'];

/** A small burst of paper offcuts when a job is finished. Skipped for people who prefer less motion. */
export function scraps() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:9';
  document.body.append(layer);
  const falls = Array.from({ length: 26 }, (_, i) => {
    const bit = document.createElement('i');
    const wide = 14 + Math.random() * 34;
    bit.style.cssText = `position:absolute;left:${50 + (Math.random() - 0.5) * 30}%;top:55%;width:${wide}px;height:${8 + Math.random() * 10}px;background:${PAPER[i % PAPER.length]};clip-path:polygon(0 8%,100% 0,97% 100%,4% 92%)`;
    layer.append(bit);
    const x = (Math.random() - 0.5) * innerWidth * 0.8;
    const up = -innerHeight * (0.25 + Math.random() * 0.35);
    const turn = (Math.random() - 0.5) * 900;
    return bit.animate([
      { transform: 'none', easing: 'cubic-bezier(.1,.7,.4,1)' },
      { transform: `translate(${x * 0.7}px, ${up}px) rotate(${turn * 0.5}deg)`, offset: 0.35, easing: 'cubic-bezier(.5,0,.9,.6)' },
      { transform: `translate(${x}px, ${innerHeight * 0.6}px) rotate(${turn}deg)` },
    ], { duration: 1300 + Math.random() * 600, fill: 'forwards' }).finished;
  });
  void Promise.allSettled(falls).then(() => layer.remove());
}

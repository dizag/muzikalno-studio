// Всеки глас има свой цвят навсякъде на страницата за песни.
const COLOURS = [["#5aa2ff", "#04142b"], ["#ff8a4c", "#2b0f00"], ["#b78bff", "#170533"], ["#e8b931", "#231900"], ["#ff7ab3", "#2e0418"], ["#5fd07a", "#04210c"]];

export function paint(node, index) {
  const [back, front] = COLOURS[index % COLOURS.length];
  node.style.setProperty("--who", back);
  node.style.setProperty("--on-who", front);
  return node;
}

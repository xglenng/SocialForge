import { Resvg } from '@resvg/resvg-js';

export function socialForgeDemoFrame(review) {
  const headline = review ? 'Review and publish' : 'Create post';
  const step = review ? 'Review your draft' : 'Choose your format';
  const rows = review ? ['Instagram + Facebook', 'Caption and video preview', 'Save draft'] : ['Image post', 'Video post', 'Carousel'];
  return new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280">
    <rect width="720" height="1280" fill="#edf1fa"/>
    <rect x="34" y="215" width="652" height="755" rx="24" fill="white" stroke="#b4c3df" stroke-width="2"/>
    <path d="M34 295H686" stroke="#dbe2ef" stroke-width="2"/>
    <g font-family="sans-serif" fill="#172338">
      <text x="66" y="269" font-size="33" font-weight="700">SocialForge</text>
      <text x="66" y="379" font-size="48" font-weight="700">${headline}</text>
      <text x="66" y="440" font-size="30">${step}</text>
      ${rows.map((label,index)=>{
        const y = 490 + index * 126;
        const active = index === (review ? 2 : 1);
        return `<rect x="66" y="${y}" width="588" height="96" rx="15" fill="${active ? '#234cb5' : '#f1f4fa'}"/>
          <text x="94" y="${y + 59}" font-size="32" font-weight="700" fill="${active ? 'white' : '#172338'}">${label}</text>`;
      }).join('')}
    </g>
  </svg>`).render().asPng();
}

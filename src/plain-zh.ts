import { INFO, MENU, type Group } from './content';
import { LOGO } from './logo';
import { pic, out, lanterns } from './plain-html';

/**
 * /zh/: Kira på forenklet kinesisk, for gjester fra Kina. Ferdig HTML uten skript og uten Google-tjenester,
 * så den virker også med kinesisk mobilabonnement (der Google, Facebook og Messenger er sperret).
 * Bare de samme fakta som den engelske siden. Drinknavn og beskrivelsene av drinkene står på engelsk, slik de står i baren.
 */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const [lat, lon] = INFO.geo;
const NAME = encodeURIComponent(INFO.name);
const AMAP = `https://uri.amap.com/marker?position=${lon},${lat}&name=${NAME}&coordinate=wgs84&callnative=1`;
const APPLE = `https://maps.apple.com/?ll=${lat},${lon}&q=${NAME}`;

const GROUP: Record<string, string> = {
  'Premium cocktails': '精选鸡尾酒', 'Kira cocktails': 'Kira 鸡尾酒', 'Gin': '金酒', 'Whiskey': '威士忌', 'Rum & liqueur': '朗姆酒和利口酒',
  'Beer': '啤酒', 'Shots': '一口杯烈酒', 'Wine & cider': '葡萄酒和苹果酒', 'Soft drinks': '软饮',
};
const NOTE: Record<string, string> = { 'Large / small': '大瓶 / 小瓶' };

const group = (g: Group) => `
        <details class="v-grp">
          <summary><span>${GROUP[g.title] ?? esc(g.title)} <small lang="en">${esc(g.title)}${g.note ? `, ${NOTE[g.note] ?? esc(g.note)}` : ''}</small></span><i>${g.items.length}</i></summary>
          <ul class="v-items">${g.items.map(i => `<li><span lang="en">${esc(i.name)}${i.note ? `<small>${esc(i.note)}</small>` : ''}</span><b>${i.p ?? ''}</b></li>`).join('')}</ul>
        </details>`;

const tel = (label: string, cls: string) => `<a class="${cls}" href="${INFO.phoneHref}">${label}</a>`;
const sec = (id: string, img: string, pos: string, body: string) => `
    <section id="${id}" class="z-sec">
      <div class="z-pic" style="--pos:${pos}">${pic(img)}</div>
      <div class="v-sheet">${body}
      </div>
    </section>`;

export function zhHTML() {
  return `
    <div class="v-home" id="top">
      <div class="v-wall">${pic('bg-pool', 'first')}</div>
      <header class="v-head">
        <h1 class="v-sign"><span class="v-sr">Kira Bar &amp; Restaurant</span>${LOGO.replace('role="img" aria-label="Kira Bar &amp; Restaurant"', 'aria-hidden="true"')}</h1>
        <p class="v-place">苏梅岛 波普（Bophut）</p>
        <p class="v-now"><b class="open">每天 14:00 至 02:00 营业</b></p>
        <p class="v-do">${tel(`打电话 ${INFO.phone}`, 'v-btn')}${out(AMAP, '高德地图', 'v-btn ghost')}${out(APPLE, '苹果地图', 'v-btn ghost')}</p>
      </header>
      ${lanterns('目录', { s2: '鸡尾酒', s3: '食物', s1: '台球', s4: '足球', s6: '活动', s8: '位置' })}
      <div class="v-about">
        <p class="v-big">一家当地的运动酒吧。游客和住在岛上的人坐在同一个吧台。</p>
        <p>有台球桌、飞镖、手工鸡尾酒和电视足球直播。</p>
        <p lang="en">${INFO.address.slice(0, 2).map(esc).join(', ')}</p>
      </div>
    </div>
${sec('s2', 'd-mojito', '50% 45%', `
        <h2>鸡尾酒</h2>
        <p class="v-lead">用泰国食材手工调制：香茅、辣椒、新鲜青柠和百香果。</p>
        <p class="v-note">价格单位为泰铢。饮品名称和说明为英文，和吧台上的菜单一样。</p>
        <div class="v-grps">${MENU.map(group).join('')}</div>`)}
${sec('s1', 'pool-game', '50% 45%', `
        <h2>Pim 和台球</h2>
        <p class="v-lead">Pim 经营 Kira。酒吧不忙的时候，她会问你要不要打一局台球。</p>
        <p>答应她吧。她看起来很温柔，但多半会赢你。</p>
        <ul class="v-list"><li>露台上有台球桌</li><li>墙上有飞镖靶</li><li>国际象棋、双陆棋和四子棋</li></ul>`)}
${sec('s4', 'sport-shot', '72% 55%', `
        <h2>足球和体育</h2>
        <p class="v-lead">在 Kira 的电视上看英超、欧冠和其他足球比赛。</p>
        <p>想看的比赛不在播？告诉 Pim。欢迎家人和朋友一起来。</p>`)}
${sec('s3', 'food-5', '50% 55%', `
        <h2>食物</h2>
        <p class="v-lead">Pim 亲自下厨，主要在白天供应。</p>
        <p>网上还没有菜单。问问 Pim 今天做什么。</p>`)}
${sec('s6', 'room-full', '50% 50%', `
        <h2>活动</h2>
        <p class="v-lead">可以在 Kira 过生日。告诉 Pim 日期和人数。</p>
        <p>也有问答之夜和卡拉OK之夜。日期每周不同，请问 Pim。</p>`)}
${sec('s8', 'front-night', '50% 50%', `
        <h2>怎么找到我们</h2>
        <p class="v-lead">在波普的主路（Main Road）上，找蓝色的霓虹招牌。</p>
        <p class="v-note">可以把下面的英文地址给司机看：</p>
        <address lang="en">${INFO.name}<br>${INFO.address.map(esc).join('<br>')}</address>
        <p><b>每天 14:00 至 02:00 营业</b><br><a href="${INFO.phoneHref}">${INFO.phone}</a></p>
        <p class="v-do">${out(AMAP, '高德地图', 'v-btn')}${out(APPLE, '苹果地图', 'v-btn ghost')}${out(INFO.maps, '谷歌地图', 'v-btn ghost')}</p>
        <p class="v-note">有户外座位，欢迎带孩子。</p>
        <section class="v-review">
          <h3>来过 Kira？</h3>
          <p>写一条简短的评价，能帮助其他游客找到我们。</p>
          <p class="v-do">${out(INFO.reviewTrip, '在 Tripadvisor（猫途鹰）评价', 'v-btn ghost')}${out(INFO.reviewGoogle, '在 Google 评价', 'v-btn ghost')}</p>
        </section>`)}

    <footer class="v-foot">
      <p>${INFO.name}，${INFO.address.slice(0, 2).join(', ')}。每天 14:00 至 02:00 营业。</p>
      <p><a href="/all/" lang="en" hreflang="en">English</a></p>
    </footer>
    <nav class="v-bar" aria-label="联系">${tel('打电话', '')}${out(AMAP, '地图')}</nav>`;
}

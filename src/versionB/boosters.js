/**
 * Version B 안티-BM 두뇌 & 가족 협동 부스터 3종
 * 1) 촌장 흥정 (업 앤 다운)
 * 2) 대장간 암호 (마스터마인드)
 * 3) 긴급 SOS (단어 설명 릴레이 + 1인 연상 퀴즈 폴백)
 */

import { escapeHtml } from '../core/escape.js';
import { icon } from '../core/icons.js';
import { sound } from '../core/audio.js';
import { showToast } from '../ui/toast.js';

export const MASTERMIND_ITEMS = [
  { id: 'wood', label: '나무', icon: 'wood' },
  { id: 'meat', label: '고기', icon: 'meat' },
  { id: 'stone', label: '돌', icon: 'stone' },
  { id: 'flame', label: '불꽃', icon: 'flame' },
];

export const SOS_WORD_DECK = [
  { word: '북극곰', taboo: ['하얀', '곰'], hint: '얼음 나라에서 물개를 잡는 크고 하얀 동물' },
  { word: '이글루', taboo: ['얼음', '집'], hint: '눈 블록을 둥글게 쌓아 만든 북극의 숙소' },
  { word: '눈사람', taboo: ['겨울', '당근'], hint: '눈 덩어리 두 개를 굴려 올리고 목도리를 감아줘요' },
  { word: '부루마블', taboo: ['주사위', '땅'], hint: '전 세계 나라를 돌며 도시를 사는 보드게임' },
  { word: '회전도끼', taboo: ['나무', '뱅글'], hint: '우리 주인공 둘레를 계속 돌며 나무를 베는 무기' },
  { word: '불도저', taboo: ['밀다', '차'], hint: '앞에 큰 삽이 달려 있어 눈이나 흙을 쭉 밀어내는 중장비' },
  { word: '망원경', taboo: ['멀리', '보다'], hint: '눈에 대고 멀리 있는 별이나 산을 크게 보는 도구' },
  { word: '나침반', taboo: ['북쪽', '바늘'], hint: '빨간 바늘이 언제나 같은 방향을 가리키는 길찾기 도구' },
  { word: '모닥불', taboo: ['나무', '뜨거운'], hint: '캠핑장에서 장작을 쌓아 피우는 따뜻한 불' },
  { word: '빙하', taboo: ['바다', '얼음'], hint: '아주 오랜 세월 동안 얼어붙어 바다에 떠 있는 거대한 얼음 덩어리' },
  { word: '썰매', taboo: ['눈', '타다'], hint: '바퀴가 없고 날이 있어 언덕에서 미끄러져 내려오는 놀이 기구' },
  { word: '잠수함', taboo: ['물속', '배'], hint: '바다 깊은 곳으로 숨어 다니는 커다란 배' },
  { word: '화산', taboo: ['불', '산'], hint: '꼭대기가 터지면 뜨거운 용암이 흘러나오는 산' },
  { word: '펭귄', taboo: ['새', '남극'], hint: '날지는 못하지만 수영을 아주 잘하는 턱시도 모양 새' },
  { word: '무지개', taboo: ['비', '일곱'], hint: '소나기가 그친 뒤 하늘에 뜨는 알록달록한 아치' },
  { word: '목도리', taboo: ['목', '따뜻'], hint: '겨울바람이 불 때 얼굴 아래에 길게 감는 천' },
  { word: '손전등', taboo: ['빛', '어두운'], hint: '밤에 손에 들고 스위치를 켜면 앞을 비춰 주는 도구' },
  { word: '보물상자', taboo: ['금', '열쇠'], hint: '자물쇠를 열면 반짝이는 동전과 선물이 가득 들어 있어요' },
  { word: '무전기', taboo: ['말', '버튼'], hint: '버튼을 누른 채 멀리 있는 친구와 목소리로 이야기하는 기계' },
  { word: '지도', taboo: ['길', '종이'], hint: '산과 강, 집이 어디에 있는지 위에서 내려다보듯 그린 그림' },
  { word: '통나무', taboo: ['나무', '둥근'], hint: '숲에서 잘라 내어 아직 판자로 만들지 않은 굵은 기둥' },
  { word: '고드름', taboo: ['지붕', '뾰족'], hint: '추운 날 처마 밑에서 물이 떨어지다 얼어 길게 매달린 것' },
  { word: '등대', taboo: ['바다', '불빛'], hint: '밤에 배들이 바위에 부딪히지 않게 멀리서 회전하며 비추는 탑' },
  { word: '헬리콥터', taboo: ['하늘', '날개'], hint: '머리 위에 프로펠러가 빙빙 돌아 제자리에서 뜨는 비행기' },
  { word: '텐트', taboo: ['캠핑', '잠'], hint: '야외에서 막대와 천을 세워 하룻밤 자는 공간' },
  { word: '우주선', taboo: ['달', '로켓'], hint: '지구 밖 별들을 탐험하러 날아가는 커다란 탈것' },
  { word: '오징어', taboo: ['다리', '바다'], hint: '먹물을 쏘며 헤엄치는 길쭉한 해산물' },
  { word: '공룡', taboo: ['티라노', '옛날'], hint: '아주아주 오래전에 지구에 살았던 거대한 파충류' },
  { word: '기차', taboo: ['레일', '칙칙폭폭'], hint: '길게 이어진 철로 위를 칸칸이 달리는 교통수단' },
  { word: '피자', taboo: ['치즈', '둥근'], hint: '조각으로 나누어 먹는 맛있는 이탈리아 음식' },
  { word: '장갑', taboo: ['손', '겨울'], hint: '손가락이 시리지 않게 양쪽에 하나씩 끼는 것' },
  { word: '성곽', taboo: ['왕', '돌'], hint: '적을 막기 위해 높고 튼튼하게 둘러 쌓은 옛날 벽' },
  { word: '눈썰매', taboo: ['언덕', '미끄러지다'], hint: '겨울에 눈 덮인 비탈을 신나게 내려오며 타는 놀이 기구' },
  { word: '고래', taboo: ['바다', '가장'], hint: '등 위로 물기둥을 뿜어 올리는 지구에서 가장 큰 포유류' },
  { word: '카메라', taboo: ['사진', '찰칵'], hint: '소중한 순간을 그림처럼 남겨 주는 기계' },
  { word: '바람개비', taboo: ['돌다', '종이'], hint: '후 불면 날개가 빙글빙글 돌아가는 장난감' },
  { word: '아이스크림', taboo: ['차가운', '달콤한'], hint: '여름에 콘이나 막대에 올려 녹기 전에 먹는 간식' },
  { word: '소방차', taboo: ['불', '사이렌'], hint: '위급할 때 빨간 불을 켜고 달려가 물을 뿌리는 차' },
  { word: '자전거', taboo: ['페달', '바퀴'], hint: '두 발로 번갈아 밟아 앞으로 나아가는 두 바퀴 탈것' },
  { word: '캠핑카', taboo: ['여행', '침대'], hint: '안에서 잠도 자고 밥도 먹을 수 있는 집 같은 자동차' },
];

export function scoreMastermind(secret, guess) {
  let exact = 0;
  let near = 0;
  const secretCount = {};
  const guessCount = {};

  for (let i = 0; i < secret.length; i += 1) {
    if (secret[i] === guess[i]) {
      exact += 1;
    } else {
      secretCount[secret[i]] = (secretCount[secret[i]] || 0) + 1;
      guessCount[guess[i]] = (guessCount[guess[i]] || 0) + 1;
    }
  }
  for (const key of Object.keys(guessCount)) {
    near += Math.min(guessCount[key], secretCount[key] || 0);
  }
  return { exact, near };
}

export function createUpDownRound(maxValue = 50) {
  const secret = 1 + Math.floor(Math.random() * maxValue);
  return {
    secret,
    min: 1,
    max: maxValue,
    triesLeft: maxValue > 60 ? 6 : 5,
    history: [],
    done: false,
    won: false,
  };
}

/**
 * 1) 촌장님 업 앤 다운 흥정 모달
 */
export function createBargainDialog({ onResult, onOpenChange }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'notebook-dialog';
  dialog.id = 'bargain-dialog';
  dialog.setAttribute('aria-labelledby', 'bargain-title');
  dialog.innerHTML = `
    <div class="dialog-head">
      <h1 id="bargain-title">${icon('deal', 20)} 촌장님과 값 흥정</h1>
      <form method="dialog">
        <button type="submit" class="dialog-close" value="close" aria-label="닫기">×</button>
      </form>
    </div>
    <div class="dialog-body" id="bargain-body"></div>
    <div class="dialog-foot">
      <form method="dialog">
        <button type="submit" class="btn btn-sm" value="close">나가기</button>
      </form>
    </div>
  `;
  document.body.appendChild(dialog);

  let round = null;
  let stake = null; // { resource, amount, basePrice }
  let availableOptions = [];
  let maxVal = 50;

  dialog.addEventListener('close', () => {
    dialog.returnValue = '';
    if (onOpenChange) onOpenChange(false);
  });

  function render() {
    const body = dialog.querySelector('#bargain-body');
    if (!round || !stake) {
      body.innerHTML = `<p style="margin:0;color:var(--ink-soft);">지금 흥정에 올릴 물건이 부족해요.<br><strong>고기 3개</strong> 또는 <strong>나무 5개</strong>를 모아 다시 와 주세요.</p>`;
      return;
    }
    const label = stake.resource === 'meat' ? '고기 3개' : '나무 5개';
    const mid = Math.floor((round.min + round.max) / 2);
    const pickerHtml = availableOptions.length > 1 && round.history.length === 0 && !round.done
      ? `<div style="display:flex;gap:6px;margin-bottom:8px;">
           ${availableOptions.map((opt) => `
             <button type="button" class="btn btn-sm ${stake.resource === opt.resource ? 'btn-primary' : ''}" data-stake="${opt.resource}">
               ${opt.resource === 'meat' ? '고기 3개 흥정' : '나무 5개 흥정'}
             </button>
           `).join('')}
         </div>`
      : '';

    const historyHtml = round.history.map(
      (h) => `
        <div class="history-row tabular">
          <span>${h.guess}</span>
          <span class="chip ${h.dir === 'hit' ? 'chip-spruce' : h.dir === 'up' ? 'chip-amber' : 'chip-glacier'}">
            ${h.dir === 'hit' ? '딱 맞았다!' : h.dir === 'up' ? '더 올려요 (UP)' : '더 내려요 (DOWN)'}
          </span>
        </div>
      `,
    ).join('');

    body.innerHTML = `
      <div class="puzzle-box">
        ${pickerHtml}
        <p style="margin:0 0 6px;font-size:0.9rem;line-height:1.45;">
          촌장님이 <strong>${label}</strong>을 보며 눈을 가늘게 뜹니다.<br>
          <strong>${round.min} ~ ${round.max}</strong> 사이의 비밀 값을 맞추면 <strong>${stake.basePrice * 3}원 대박!</strong>
          <br><span style="color:var(--ink-soft);font-size:0.8rem;">못 맞춰도 기본 값(${stake.basePrice}원)은 그대로 받아요.</span>
        </p>
        <div style="display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap;">
          <span class="chip chip-amber tabular">남은 기회 ${round.triesLeft}번</span>
          <span class="chip tabular">범위 ${round.min}~${round.max}</span>
        </div>
      </div>

      ${round.done
        ? `<div class="victory-banner" style="margin-top:8px;">
             ${icon(round.won ? 'crown' : 'money', 28)}
             <div>
               <strong>${round.won ? `흥정 대성공! +${stake.basePrice * 3}원` : `정답은 ${round.secret}! 정가 +${stake.basePrice}원`}</strong>
               <span>${round.won ? '촌장님이 웃으며 두툼한 지폐 묶음을 건넸어요.' : '다음엔 가운데 숫자부터 불러 보면 훨씬 쉬워요.'}</span>
             </div>
           </div>`
        : `<form id="bargain-form" style="display:flex;gap:8px;">
             <input id="bargain-guess" class="field-input tabular" type="number" inputmode="numeric" min="${round.min}" max="${round.max}" placeholder="숫자 입력 (${round.min}~${round.max})" autofocus required>
             <button type="submit" class="btn btn-primary">부르기</button>
           </form>
           <div style="margin-top:8px;display:flex;justify-content:flex-end;">
             <button type="button" class="btn btn-sm btn-ghost tabular" id="btn-bargain-mid">가운데 값 (${mid}) 넣기</button>
           </div>`
      }

      <div class="puzzle-history">${historyHtml}</div>
    `;

    body.querySelectorAll('[data-stake]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = btn.getAttribute('data-stake');
        const next = availableOptions.find((o) => o.resource === res);
        if (!next) return;
        stake = next;
        round = createUpDownRound(maxVal);
        render();
      });
    });

    const midBtn = body.querySelector('#btn-bargain-mid');
    const form = body.querySelector('#bargain-form');
    if (form) {
      const input = body.querySelector('#bargain-guess');
      if (midBtn && input) {
        midBtn.addEventListener('click', () => {
          input.value = String(mid);
          input.focus();
        });
      }
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        sound.unlock();
        const g = Math.round(Number(input.value));
        if (!Number.isFinite(g) || g < round.min || g > round.max) {
          showToast(`${round.min}부터 ${round.max} 사이의 숫자를 넣어 주세요.`, 'amber');
          return;
        }
        round.triesLeft -= 1;
        if (g === round.secret) {
          round.history.unshift({ guess: g, dir: 'hit' });
          round.done = true;
          round.won = true;
          sound.playVictory();
          onResult({ won: true, stake, reward: stake.basePrice * 3 });
        } else {
          const dir = g < round.secret ? 'up' : 'down';
          if (dir === 'up') round.min = Math.max(round.min, g + 1);
          else round.max = Math.min(round.max, g - 1);
          round.history.unshift({ guess: g, dir });
          if (round.triesLeft <= 0) {
            round.done = true;
            round.won = false;
            sound.playCash();
            onResult({ won: false, stake, reward: stake.basePrice });
          } else {
            sound.playPickup();
          }
        }
        render();
        const nextInput = body.querySelector('#bargain-guess');
        if (nextInput) nextInput.focus();
      });
    }
  }

  return {
    open(sim) {
      availableOptions = [];
      if (sim.resources.meat >= 3) availableOptions.push({ resource: 'meat', amount: 3, basePrice: 18 });
      if (sim.resources.wood >= 5) availableOptions.push({ resource: 'wood', amount: 5, basePrice: 15 });
      stake = availableOptions[0] || null;
      maxVal = sim.continentIndex >= 3 ? 100 : 50;
      round = stake ? createUpDownRound(maxVal) : null;
      render();
      if (!dialog.open) {
        if (onOpenChange) onOpenChange(true);
        dialog.showModal();
      }
    },
  };
}

/**
 * 2) 대장간 암호 (마스터마인드) 모달
 */
export function createForgeDialog({ onFinish, onOpenChange }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'notebook-dialog';
  dialog.id = 'forge-dialog';
  dialog.setAttribute('aria-labelledby', 'forge-title');
  dialog.innerHTML = `
    <div class="dialog-head">
      <h1 id="forge-title">${icon('anvil', 20)} 대장간 암호 풀기</h1>
      <form method="dialog">
        <button type="submit" class="dialog-close" value="close" aria-label="닫기">×</button>
      </form>
    </div>
    <div class="dialog-body" id="forge-body"></div>
    <div class="dialog-foot">
      <form method="dialog">
        <button type="submit" class="btn btn-sm" value="close">닫기</button>
      </form>
    </div>
  `;
  document.body.appendChild(dialog);

  let secret = [];
  let guess = [null, null, null, null];
  let history = [];
  let triesLeft = 5;
  let target = 'axe'; // 'axe' | 'truck'
  let done = false;
  let won = false;
  let reported = false;

  dialog.addEventListener('close', () => {
    if (!reported && history.length > 0 && onFinish) {
      reported = true;
      onFinish({ won: false, target, tried: true });
    }
    dialog.returnValue = '';
    if (onOpenChange) onOpenChange(false);
  });

  function startRound(sim) {
    target = sim.truck.level < 5 && (sim.player.axeLevel >= sim.truck.level + 1) ? 'truck' : 'axe';
    if (sim.player.axeLevel >= 5 && sim.truck.level < 5) target = 'truck';
    secret = Array.from({ length: 4 }, () => MASTERMIND_ITEMS[Math.floor(Math.random() * MASTERMIND_ITEMS.length)].id);
    guess = [null, null, null, null];
    history = [];
    triesLeft = 5;
    done = false;
    won = false;
    reported = false;
  }

  function itemOf(id) {
    return MASTERMIND_ITEMS.find((x) => x.id === id);
  }

  function render() {
    const body = dialog.querySelector('#forge-body');
    const targetName = target === 'truck' ? '작업차' : '회전 도끼';

    const slotHtml = guess.map((id, i) => {
      if (!id) return `<button type="button" class="mm-slot" data-clear-slot="${i}">${i + 1}</button>`;
      const it = itemOf(id);
      return `<button type="button" class="mm-slot is-filled" data-clear-slot="${i}">${icon(it.icon, 18)}<span>${it.label}</span></button>`;
    }).join('');

    const paletteHtml = MASTERMIND_ITEMS.map(
      (it) => `<button type="button" class="btn btn-sm" data-pick="${it.id}">${icon(it.icon, 16)} ${it.label}</button>`,
    ).join('');

    const historyHtml = history.map((h) => {
      const icons = h.guess.map((id) => icon(itemOf(id).icon, 18)).join(' ');
      const pegs = [];
      for (let i = 0; i < h.exact; i += 1) pegs.push('<span class="mm-peg is-exact" title="자리+재료 일치"></span>');
      for (let i = 0; i < h.near; i += 1) pegs.push('<span class="mm-peg is-near" title="재료만 일치"></span>');
      while (pegs.length < 4) pegs.push('<span class="mm-peg"></span>');
      return `<div class="history-row"><span style="display:flex;gap:6px;align-items:center;">${icons}</span><span class="mm-pegs">${pegs.join('')}</span></div>`;
    }).join('');

    body.innerHTML = `
      <div class="puzzle-box">
        <p style="margin:0;font-size:0.86rem;line-height:1.45;">
          4칸 재료 순서를 5번 안에 맞추면 <strong>${targetName}</strong>을 재료 없이 <strong>즉시 1레벨 강화</strong>해요!<br>
          <span style="font-size:0.78rem;color:var(--ink-soft);">초록 동그라미 = 자리·재료 일치 / 노랑 = 재료만 일치 (중복 가능)</span>
        </p>
        <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm ${target === 'axe' ? 'btn-primary' : ''}" data-target="axe">도끼 강화 노리기</button>
          <button type="button" class="btn btn-sm ${target === 'truck' ? 'btn-amber' : ''}" data-target="truck">작업차 강화 노리기</button>
          <span class="chip tabular" style="margin-left:auto;">남은 기회 ${triesLeft}번</span>
        </div>
      </div>

      ${done
        ? `<div class="victory-banner">
             ${icon(won ? 'spark' : 'anvil', 28)}
             <div>
               <strong>${won ? `암호 해독 성공! ${targetName} 강화 완료` : '아쉽지만 불꽃이 꺼졌어요'}</strong>
               <span>${won ? '대장장이가 박수를 치며 장비를 벼려 줬습니다.' : `정답 조합: ${secret.map((id) => itemOf(id).label).join(' · ')}`}</span>
             </div>
           </div>`
        : `<div class="mm-slot-row">${slotHtml}</div>
           <div class="mm-palette">${paletteHtml}</div>
           <button type="button" class="btn btn-primary btn-block" id="btn-mm-submit" ${guess.includes(null) ? 'disabled' : ''}>조합 시험하기</button>`
      }

      <div class="puzzle-history">${historyHtml}</div>
    `;

    body.querySelectorAll('[data-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (history.length > 0 || done) return;
        target = btn.getAttribute('data-target');
        render();
      });
    });

    body.querySelectorAll('[data-clear-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-clear-slot'));
        guess[idx] = null;
        render();
      });
    });

    body.querySelectorAll('[data-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-pick');
        const emptyIdx = guess.indexOf(null);
        if (emptyIdx === -1) return;
        guess[emptyIdx] = id;
        render();
      });
    });

    const submit = body.querySelector('#btn-mm-submit');
    if (submit) {
      submit.addEventListener('click', () => {
        sound.unlock();
        if (guess.includes(null)) return;
        const { exact, near } = scoreMastermind(secret, guess);
        history.unshift({ guess: guess.slice(), exact, near });
        triesLeft -= 1;
        if (exact === 4) {
          done = true;
          won = true;
          reported = true;
          sound.playVictory();
          if (onFinish) onFinish({ won: true, target, tried: true });
        } else if (triesLeft <= 0) {
          done = true;
          won = false;
          reported = true;
          sound.playError();
          if (onFinish) onFinish({ won: false, target, tried: true });
        } else {
          guess = [null, null, null, null];
          sound.playStoneHit();
        }
        render();
      });
    }
  }

  return {
    open(sim) {
      startRound(sim);
      render();
      if (!dialog.open) {
        if (onOpenChange) onOpenChange(true);
        dialog.showModal();
      }
    },
  };
}

/**
 * 3) 긴급 SOS 단어 릴레이 모달 (2~4인 금기어 설명 / 1인 자동 3지선다 폴백)
 */
export function createSosDialog({ onFinish, onOpenChange }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'notebook-dialog';
  dialog.id = 'sos-dialog';
  dialog.setAttribute('aria-labelledby', 'sos-title');
  dialog.innerHTML = `
    <div class="dialog-head">
      <h1 id="sos-title">${icon('sos', 20)} 긴급 SOS 지원 요청</h1>
      <form method="dialog">
        <button type="submit" class="dialog-close" value="close" aria-label="닫기">×</button>
      </form>
    </div>
    <div class="dialog-body" id="sos-body"></div>
    <div class="dialog-foot">
      <form method="dialog">
        <button type="submit" class="btn btn-sm" value="close">닫기</button>
      </form>
    </div>
  `;
  document.body.appendChild(dialog);

  let timerId = null;
  let timeLeft = 20;
  let card = null;
  let soloChoices = [];
  let isSolo = false;
  let explainer = '리오';
  let guesser = '형';
  let ended = false;
  let passLeft = 1;
  let deckBag = [];

  function stopTimer() {
    if (timerId) {
      window.clearInterval(timerId);
      timerId = null;
    }
  }

  dialog.addEventListener('close', () => {
    stopTimer();
    if (!ended && onFinish) {
      ended = true;
      onFinish({ won: false });
    }
    dialog.returnValue = '';
    if (onOpenChange) onOpenChange(false);
  });

  function pickCard() {
    if (deckBag.length === 0) {
      deckBag = SOS_WORD_DECK.map((_, i) => i);
      for (let i = deckBag.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [deckBag[i], deckBag[j]] = [deckBag[j], deckBag[i]];
      }
    }
    const idx = deckBag.pop();
    const chosen = SOS_WORD_DECK[idx];
    const others = SOS_WORD_DECK.filter((_, i) => i !== idx);
    const distractors = [];
    while (distractors.length < 2 && others.length > 0) {
      const r = Math.floor(Math.random() * others.length);
      distractors.push(others.splice(r, 1)[0].word);
    }
    const choices = [chosen.word, ...distractors];
    for (let i = choices.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [choices[i], choices[j]] = [choices[j], choices[i]];
    }
    return { chosen, choices };
  }

  function render() {
    const body = dialog.querySelector('#sos-body');
    const pct = Math.max(0, Math.min(100, (timeLeft / 20) * 100));

    if (isSolo) {
      body.innerHTML = `
        <p style="margin:0;font-size:0.86rem;color:var(--ink-soft);">혼자 탐험 중이네요! 설명을 읽고 20초 안에 맞는 단어를 골라 주세요.</p>
        <div class="sos-timer-bar"><div class="sos-timer-fill ${timeLeft <= 6 ? 'is-low' : ''}" id="sos-fill" style="width:${pct}%"></div></div>
        <div class="sos-word-card">
          <div style="font-size:0.8rem;font-weight:800;color:var(--ink-soft);">남은 시간 <span id="sos-sec" class="tabular">${timeLeft}</span>초</div>
          <p style="margin:10px 0 4px;font-size:1.12rem;font-weight:800;line-height:1.45;">${card.hint}</p>
        </div>
        <div style="display:grid;gap:8px;">
          ${soloChoices.map((w) => `<button type="button" class="btn btn-block" data-solo="${w}">${w}</button>`).join('')}
        </div>
      `;
      body.querySelectorAll('[data-solo]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (ended) return;
          sound.unlock();
          const ans = btn.getAttribute('data-solo');
          if (ans === card.word) {
            ended = true;
            stopTimer();
            sound.playVictory();
            if (onFinish) onFinish({ won: true });
            dialog.close('ok');
          } else {
            sound.playError();
            showToast('아쉽지만 다른 단어예요. 다시 골라 보세요!', 'amber');
          }
        });
      });
    } else {
      body.innerHTML = `
        <p style="margin:0;font-size:0.88rem;line-height:1.45;">
          <strong>${escapeHtml(explainer)}</strong>님만 화면을 보고, 아래 <strong>금기어를 쓰지 않고</strong> 설명해 주세요!<br>
          <strong>${escapeHtml(guesser)}</strong>님이 20초 안에 맞추면 <strong>무적 제설차 18초 + 경비원 2명</strong> 출동!
        </p>
        <div class="sos-timer-bar"><div class="sos-timer-fill ${timeLeft <= 6 ? 'is-low' : ''}" id="sos-fill" style="width:${pct}%"></div></div>
        <div class="sos-word-card">
          <div style="font-size:0.8rem;font-weight:800;color:var(--ink-soft);">남은 시간 <span id="sos-sec" class="tabular">${timeLeft}</span>초</div>
          <div class="sos-secret-word">${escapeHtml(card.word)}</div>
          <div style="font-size:0.78rem;font-weight:800;color:var(--berry-dark);margin-bottom:6px;">말하면 안 되는 금기어</div>
          <div class="sos-taboo-list">
            ${card.taboo.map((t) => `<span class="sos-taboo">${escapeHtml(t)}</span>`).join('')}
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <button type="button" class="btn" id="btn-sos-pass" ${passLeft <= 0 ? 'disabled' : ''}>다른 단어 (${passLeft})</button>
          <button type="button" class="btn btn-primary" id="btn-sos-hit">맞췄어요!</button>
        </div>
      `;
      body.querySelector('#btn-sos-pass').addEventListener('click', () => {
        if (ended || passLeft <= 0) return;
        passLeft -= 1;
        const next = pickCard();
        card = next.chosen;
        soloChoices = next.choices;
        render();
      });
      body.querySelector('#btn-sos-hit').addEventListener('click', () => {
        if (ended) return;
        ended = true;
        stopTimer();
        sound.unlock();
        sound.playVictory();
        if (onFinish) onFinish({ won: true });
        dialog.close('ok');
      });
    }
  }

  return {
    open({ names = ['리오'], captainIndex = 0 }) {
      const cleanNames = names.filter((n) => n && n.trim());
      isSolo = cleanNames.length <= 1;
      explainer = cleanNames[captainIndex % cleanNames.length] || '리오';
      guesser = cleanNames[(captainIndex + 1) % cleanNames.length] || '가족';
      const next = pickCard();
      card = next.chosen;
      soloChoices = next.choices;
      timeLeft = 20;
      passLeft = 1;
      ended = false;
      render();
      stopTimer();
      timerId = window.setInterval(() => {
        timeLeft -= 1;
        const secEl = dialog.querySelector('#sos-sec');
        const fillEl = dialog.querySelector('#sos-fill');
        if (secEl) secEl.textContent = String(Math.max(0, timeLeft));
        if (fillEl) {
          fillEl.style.width = `${Math.max(0, (timeLeft / 20) * 100)}%`;
          if (timeLeft <= 6) fillEl.classList.add('is-low');
        }
        if (timeLeft <= 0) {
          ended = true;
          stopTimer();
          sound.playError();
          if (onFinish) onFinish({ won: false });
          showToast('시간이 지났어요. 20초 뒤 다시 SOS를 눌러 보세요.', 'amber');
          dialog.close('timeout');
        }
      }, 1000);
      if (!dialog.open) {
        if (onOpenChange) onOpenChange(true);
        dialog.showModal();
      }
    },
  };
}

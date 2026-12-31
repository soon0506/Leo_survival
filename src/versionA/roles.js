/**
 * Version A 〈화이트아웃 관제실〉 1~4인 역할 구성 정의
 * 같은 4자리 작전 코드만 맞추면 서버 없이 각 폰이 맡은 정보만 보여준다.
 */

import { RADIO_BOOST_SLOTS } from '../core/prng.js';

export const ROLES_META = {
  explorer: {
    id: 'explorer',
    name: '현장 탐험가',
    short: '탐험가',
    icon: 'axe',
    desc: '눈보라 속에서 직접 도끼를 돌리고 작업차를 몰며 나무·곰·적 성을 돌파해요.',
    view: 'field',
  },
  commander: {
    id: 'commander',
    name: '위성 관제사',
    short: '관제사',
    icon: 'radar',
    desc: '전체 지도와 지형물(눈사람·깃발), 보물, 적 성 위치를 보며 말로 길을 안내해요.',
    view: 'command',
  },
  tactical: {
    id: 'tactical',
    name: '경보·전술관',
    short: '전술관',
    icon: 'sword',
    desc: '적 성 좌표와 출격 타이머를 지키고, 경비대 증원·성벽 보강 무전 코드를 해독해요.',
    view: 'command',
  },
  logistics: {
    id: 'logistics',
    name: '보급·암호관',
    short: '보급관',
    icon: 'radio',
    desc: '황금 나무·설계도 위치와 강화 요령을 챙기고, 보급·터보 제설차 무전 코드를 열어요.',
    view: 'command',
  },
};

export function getRolesForPlayerCount(count) {
  const n = Math.max(1, Math.min(4, Number(count) || 1));
  if (n === 1) return ['explorer'];
  if (n === 2) return ['explorer', 'commander'];
  if (n === 3) return ['explorer', 'commander', 'logistics'];
  return ['explorer', 'commander', 'tactical', 'logistics'];
}

export function getRadioSlotsForRole(roleId, playerCount) {
  if (playerCount <= 2) {
    // 2인일 때는 관제사가 4개 무전 코드를 모두 맡아 호흡을 맞춘다.
    return RADIO_BOOST_SLOTS.slice();
  }
  if (playerCount === 3) {
    if (roleId === 'commander') {
      return RADIO_BOOST_SLOTS.filter(
        (s) => s.id === 'clear_sky' || s.id === 'guard_reinforce' || s.id === 'wall_fortify',
      );
    }
    if (roleId === 'logistics') {
      return RADIO_BOOST_SLOTS.filter((s) => s.id === 'supply_drop' || s.id === 'turbo_truck');
    }
    return [];
  }
  // 4인 모드
  if (roleId === 'commander') {
    return RADIO_BOOST_SLOTS.filter((s) => s.id === 'clear_sky');
  }
  if (roleId === 'tactical') {
    return RADIO_BOOST_SLOTS.filter((s) => s.id === 'guard_reinforce' || s.id === 'wall_fortify');
  }
  if (roleId === 'logistics') {
    return RADIO_BOOST_SLOTS.filter((s) => s.id === 'supply_drop' || s.id === 'turbo_truck');
  }
  return [];
}

export function getRoleBrief(roleId, continent) {
  if (roleId === 'commander') {
    return `눈보라에 갇힌 탐험가에게 지형물(눈사람·깃발·연못)을 기준으로 길을 알려주세요. 적 습격 타이머도 꼭 챙겨 주세요!`;
  }
  if (roleId === 'tactical') {
    return `적 성 ${continent.castleCount || 3}기를 차례로 안내하고, 습격 ${Math.round(continent.raidInterval)}초 주기가 끝나기 전에 집·장벽을 짓거나 경비대 코드를 불러 주세요.`;
  }
  if (roleId === 'logistics') {
    return `황금 나무와 고대 작업차 설계도 위치를 먼저 찍어 주고, 위급할 때 보급·터보 제설차 코드를 불러 주세요.`;
  }
  return '';
}

export function getNextRoleSwapAdvice(playerCount) {
  if (playerCount <= 1) return '다음 대륙은 더 추워져요. 도끼와 작업차를 아껴서 올려 보세요.';
  if (playerCount === 2) return '이번엔 역할을 바꿔 볼까요? 방금 관제했던 사람이 다음 대륙 탐험가를 맡아 보세요!';
  return '탐험가 자리를 한 칸씩 돌려 가며 맡으면 훨씬 재미있어요. 다음 대륙에서 교대해 보세요!';
}

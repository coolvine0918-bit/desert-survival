/**
 * 사막 생존 작전 미션 & 자연재해(모래폭풍 / 돌발 홍수) 이벤트 관리자
 */
export class MissionManager {
  constructor() {
    this.reset();
  }

  reset() {
    // stage: 1(그늘막 재료 수집) -> 2(그늘막 설치) -> 3(부품 3종 수집) -> 4(통신탑 수리) -> 5(최종 30초 버티기) -> 6(완료)
    this.stage = 1;
    this.scrapCollected = 0;
    this.scrapRequired = 2;
    this.partsCollected = 0;
    this.partsRequired = 3;
    this.shelterBuilt = false;
    this.finalHoldTimer = 30;

    // 주기적 자연재해 타이머 (돌발 홍수와 모래폭풍이 번갈아 발생)
    this.disasterState = 'calm'; // 'calm' | 'warning' | 'active'
    this.disasterType = 'flood'; // 'flood' | 'sandstorm'
    this.disasterTimer = 24;
  }

  // 하위 호환용 getter
  get stormState() {
    return this.disasterType === 'sandstorm' ? this.disasterState : 'calm';
  }

  get floodState() {
    return this.disasterType === 'flood' ? this.disasterState : 'calm';
  }

  get stormTimer() {
    return this.disasterTimer;
  }

  updateStorm(dt) {
    // 최종 버티기 단계에서는 상시 모래폭풍
    if (this.stage === 5) {
      this.disasterType = 'sandstorm';
      this.disasterState = 'active';
      this.finalHoldTimer = Math.max(0, this.finalHoldTimer - dt);
      if (this.finalHoldTimer <= 0) {
        this.stage = 6;
        return 'victory';
      }
      return null;
    }

    this.disasterTimer -= dt;
    if (this.disasterState === 'calm' && this.disasterTimer <= 0) {
      this.disasterState = 'warning';
      this.disasterTimer = 9;
      return `${this.disasterType}_warning`;
    } else if (this.disasterState === 'warning' && this.disasterTimer <= 0) {
      this.disasterState = 'active';
      this.disasterTimer = 13;
      return `${this.disasterType}_active`;
    } else if (this.disasterState === 'active' && this.disasterTimer <= 0) {
      const finishedType = this.disasterType;
      this.disasterState = 'calm';
      this.disasterType = finishedType === 'flood' ? 'sandstorm' : 'flood';
      this.disasterTimer = 30;
      return `${finishedType}_calm`;
    }
    return null;
  }

  onCollectScrap() {
    this.scrapCollected += 1;
    if (this.stage === 1 && this.scrapCollected >= this.scrapRequired) {
      this.stage = 2;
    }
  }

  onBuildShelter() {
    this.shelterBuilt = true;
    if (this.stage === 2) {
      this.stage = 3;
    }
  }

  onCollectPart() {
    this.partsCollected += 1;
    if (this.stage === 3 && this.partsCollected >= this.partsRequired) {
      this.stage = 4;
    }
  }

  onActivateTower() {
    if (this.stage === 4) {
      this.stage = 5;
      this.finalHoldTimer = 30;
    }
  }

  getHudInfo() {
    switch (this.stage) {
      case 1:
        return {
          badge: 'MISSION 1',
          text: `그늘막 재료를 모으세요 (${this.scrapCollected}/${this.scrapRequired})`
        };
      case 2:
        return {
          badge: 'MISSION 1-2',
          text: '캠프 중앙(점선 구역)에 그늘막을 설치하세요!'
        };
      case 3:
        return {
          badge: 'MISSION 2',
          text: `사막 곳곳의 통신 부품 3개를 회수하세요 (${this.partsCollected}/${this.partsRequired})`
        };
      case 4:
        return {
          badge: 'MISSION 3',
          text: '통신탑으로 돌아가 부품을 장착하세요!'
        };
      case 5:
        return {
          badge: 'FINAL HOLD',
          text: `구조 신호 송신 중! 모래폭풍을 버티세요 (${Math.ceil(this.finalHoldTimer)}초)`
        };
      default:
        return {
          badge: 'CLEAR',
          text: '구조 헬기 도착! 생존 성공!'
        };
    }
  }
}

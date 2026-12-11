/**
 * 사막 생존 작전 미션 & 모래폭풍 이벤트 관리자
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

    // 주기적 모래폭풍 타이머
    this.stormState = 'calm'; // 'calm' | 'warning' | 'active'
    this.stormTimer = 42;
  }

  updateStorm(dt) {
    // 최종 버티기 단계에서는 상시 모래폭풍
    if (this.stage === 5) {
      this.stormState = 'active';
      this.finalHoldTimer = Math.max(0, this.finalHoldTimer - dt);
      if (this.finalHoldTimer <= 0) {
        this.stage = 6;
        return 'victory';
      }
      return null;
    }

    this.stormTimer -= dt;
    if (this.stormState === 'calm' && this.stormTimer <= 0) {
      this.stormState = 'warning';
      this.stormTimer = 10;
      return 'storm_warning';
    } else if (this.stormState === 'warning' && this.stormTimer <= 0) {
      this.stormState = 'active';
      this.stormTimer = 12;
      return 'storm_active';
    } else if (this.stormState === 'active' && this.stormTimer <= 0) {
      this.stormState = 'calm';
      this.stormTimer = 48;
      return 'storm_calm';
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

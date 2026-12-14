/**
 * 설원 생존 작전 미션 & 자연재해(극지 눈보라 / 극한 한파) 관리자
 */
export class MissionManager {
  constructor() {
    this.reset();
  }

  reset() {
    this.stage = 1;
    this.woodCollected = 0;
    this.woodRequired = 5;
    this.partsCollected = 0;
    this.partsRequired = 5;
    this.shelterBuilt = false;
    this.finalHoldTimer = 10;

    // 주기적 재난: 극지 눈보라(blizzard) <-> 극한 한파(freeze)
    this.disasterState = 'calm'; // 'calm' | 'warning' | 'active'
    this.disasterType = 'blizzard';
    this.disasterTimer = 22;
  }

  updateDisaster(dt) {
    if (this.stage === 5) {
      this.disasterType = 'blizzard';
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
      this.disasterType = finishedType === 'blizzard' ? 'freeze' : 'blizzard';
      this.disasterTimer = 28;
      return `${finishedType}_calm`;
    }
    return null;
  }

  onCollectWood() {
    this.woodCollected += 1;
    if (this.stage === 1 && this.woodCollected >= this.woodRequired) {
      this.stage = 2;
    }
  }

  onBuildShelter() {
    this.shelterBuilt = true;
    if (this.stage === 2) {
      this.stage = 3;
      // 이글루 건설 전에 부품을 미리 다 모았으면 바로 기지 가동 단계로
      if (this.partsCollected >= this.partsRequired) {
        this.stage = 4;
      }
    }
  }

  onCollectPart() {
    this.partsCollected += 1;
    if (this.stage === 3 && this.partsCollected >= this.partsRequired) {
      this.stage = 4;
    }
  }

  onActivateBase() {
    if (this.stage === 4) {
      this.stage = 5;
      this.finalHoldTimer = 10;
    }
  }

  getHudInfo() {
    switch (this.stage) {
      case 1:
        return {
          badge: 'MISSION 1',
          text: `방한·장작 재료를 모으세요 (${this.woodCollected}/${this.woodRequired})`
        };
      case 2:
        return {
          badge: 'MISSION 1-2',
          text: '캠프 중앙(점선 구역)에 이글루 & 모닥불을 세우세요!'
        };
      case 3:
        return {
          badge: 'MISSION 2',
          text: `설원 곳곳의 무전 기지 부품 5개를 회수하세요 (${this.partsCollected}/${this.partsRequired})`
        };
      case 4:
        return {
          badge: 'MISSION 3',
          text: '극지 무전 기지로 돌아가 부품을 장착하세요!'
        };
      case 5:
        return {
          badge: 'FINAL ESCAPE',
          text: `눈보라 속에서 ${Math.ceil(this.finalHoldTimer)}초 버티면 구조 헬기 도착!`
        };
      default:
        return {
          badge: 'VICTORY',
          text: '극지 설원 탈출 성공!'
        };
    }
  }
}

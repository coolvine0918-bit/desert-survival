/**
 * 열대우림 생존 작전 미션 & 자연재해(열대 스콜 / 독충 떼 습격) 관리자
 */
export class MissionManager {
  constructor() {
    this.reset();
  }

  reset() {
    // stage: 1(대나무/야자잎 수집) -> 2(고상 쉼터 설치) -> 3(뗏목 부품 3종 수집) -> 4(선착장 뗏목 조립) -> 5(최종 10초 스콜 버티기) -> 6(완료)
    this.stage = 1;
    this.woodCollected = 0;
    this.woodRequired = 5;
    this.partsCollected = 0;
    this.partsRequired = 5;
    this.shelterBuilt = false;
    this.finalHoldTimer = 10;

    // 주기적 재난: 열대 스콜(squall) <-> 독충 떼 습격(swarm)
    this.disasterState = 'calm'; // 'calm' | 'warning' | 'active'
    this.disasterType = 'squall'; // 'squall' | 'swarm'
    this.disasterTimer = 22;
  }

  updateDisaster(dt) {
    // 최종 탈출 대기 단계에서는 상시 스콜
    if (this.stage === 5) {
      this.disasterType = 'squall';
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
      this.disasterType = finishedType === 'squall' ? 'swarm' : 'squall';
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
      // 쉼터 설치 전에 부품을 미리 다 모았으면 바로 뗏목 조립 단계로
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

  onBuildRaft() {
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
          text: `대나무·야자잎 재료를 모으세요 (${this.woodCollected}/${this.woodRequired})`
        };
      case 2:
        return {
          badge: 'MISSION 1-2',
          text: '캠프 중앙(점선 구역)에 고상 쉼터 & 모닥불을 세우세요!'
        };
      case 3:
        return {
          badge: 'MISSION 2',
          text: `정글 곳곳의 뗏목 부품 5개를 회수하세요 (${this.partsCollected}/${this.partsRequired})`
        };
      case 4:
        return {
          badge: 'MISSION 3',
          text: '강가 선착장으로 돌아가 탈출 뗏목을 조립하세요!'
        };
      case 5:
        return {
          badge: 'FINAL ESCAPE',
          text: `폭우 속에서 ${Math.ceil(this.finalHoldTimer)}초 버티면 뗏목 출항!`
        };
      default:
        return {
          badge: 'VICTORY',
          text: '정글 탈출 성공!'
        };
    }
  }
}

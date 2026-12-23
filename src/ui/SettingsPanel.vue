<script setup lang="ts">
import { computed } from "vue";
import { Switch as VanSwitch } from "vant";
import { SwitchRoot, SwitchThumb } from "reka-ui";
import { Building2, Compass, ExternalLink, FolderGit2, MessageSquare, Ruler } from "@lucide/vue";
import { setTeachingLiftFromUi, toggleCompassFromUi, uiState } from "./bridge";

const repoUrl = "https://github.com/Anat0le7204/SMS_Navigator";
const feedbackUrl = "https://v.wjx.cn/vm/euhnZf9.aspx";

const compassStatus = computed(() => {
  const c = uiState.compass;
  const on = c.enabled && c.supported;
  const hardDisabled = c.phase === "checking" || c.phase === "unsupported";

  let text: string;
  let title: string;
  if (c.phase === "checking") {
    text = "检测中…";
    title = "正在检测指南针…";
  } else if (c.phase === "prompt") {
    text = "需要授权，点击开关";
    title = "点击授权使用设备指南针";
  } else if (c.phase === "unsupported") {
    text = c.reason || "当前设备不支持";
    title = c.reason || "当前设备不支持指南针";
  } else if (c.phase === "denied") {
    text = "权限已拒绝，点击重试";
    title = "方向权限已被拒绝，点击重新授权";
  } else if (on) {
    text = "已开启，开始导航后地图跟随朝向";
    title = "已开启：开始导航后地图跟随朝向（点击关闭）";
  } else {
    text = "已关闭";
    title = "开启后，开始导航时地图跟随设备朝向";
  }

  let tone: "on" | "off" | "warn" = "off";
  if (on) tone = "on";
  else if (c.phase === "denied" || c.phase === "unsupported") tone = "warn";

  return { on, hardDisabled, text, title, tone };
});

function onGyroChange(value: unknown): void {
  if (typeof value === "boolean") toggleCompassFromUi();
}

function onElevatorChange(value: unknown): void {
  if (typeof value === "boolean") setTeachingLiftFromUi(value);
}

function onElevatorKeydown(): void {
  setTeachingLiftFromUi(!uiState.teachingLift);
}
</script>

<template>
  <div class="settings-panel">
    <section class="settings-section" aria-labelledby="settings-nav-title">
      <h3 id="settings-nav-title" class="settings-section-title">导航与方向</h3>
      <div class="settings-card">
        <div class="setting-row">
          <span class="setting-icon" aria-hidden="true"><Compass :size="19" /></span>
          <div class="setting-copy">
            <div class="setting-label-row">
              <span class="setting-label">陀螺仪方向</span>
              <span class="setting-state" :class="`tone-${compassStatus.tone}`" aria-live="polite">
                {{ compassStatus.text }}
              </span>
            </div>
            <p class="setting-desc">导航时按手机朝向旋转地图，文字与标记保持正立。</p>
          </div>
          <SwitchRoot
            :model-value="compassStatus.on"
            class="reka-switch"
            aria-label="陀螺仪方向"
            data-compass-toggle
            :title="compassStatus.title"
            :aria-disabled="compassStatus.hardDisabled ? 'true' : 'false'"
            @update:model-value="onGyroChange"
          >
            <SwitchThumb class="reka-switch-thumb" />
          </SwitchRoot>
        </div>

        <div class="settings-divider" role="presentation"></div>

        <div class="setting-row">
          <span class="setting-icon" aria-hidden="true"><Building2 :size="19" /></span>
          <div class="setting-copy">
            <div class="setting-label-row">
              <span class="setting-label">教学楼电梯</span>
              <span class="setting-state" :class="uiState.teachingLift ? 'tone-on' : 'tone-off'" aria-live="polite">
                当前：{{ uiState.teachingLift ? "允许使用" : "不使用" }}
              </span>
            </div>
            <p class="setting-desc">
              默认关闭，路线优先步行楼梯；开启后可使用教学楼电梯，到达仅电梯可达的教室。学生请走楼梯；其他楼栋电梯不受此开关影响。
            </p>
          </div>
          <VanSwitch
            :model-value="uiState.teachingLift"
            size="26px"
            aria-label="允许使用教学楼电梯"
            class="vant-switch"
            @update:model-value="onElevatorChange"
            @keydown.space.prevent="onElevatorKeydown"
            @keydown.enter.prevent="onElevatorKeydown"
          />
        </div>
      </div>
    </section>

    <section class="settings-section" aria-labelledby="settings-distance-title">
      <h3 id="settings-distance-title" class="settings-section-title">距离与时间说明</h3>
      <div class="settings-info-card">
        <span class="settings-info-icon" aria-hidden="true"><Ruler :size="18" /></span>
        <div class="settings-info-copy">
          <p>路线距离按校园步道中心线与楼层走廊估算，预计时长以约 1.25 m/s 的步行速度并计入上下楼时间计算。</p>
          <p class="settings-info-note">
            距离为地图路网估算值，跨层按楼梯 9 米/层、电梯 6
            米/层折算。实际步行距离与时间会因路线选择、人流和楼梯通行情况略有差异。数据来源：onemap.top
            深圳中学室内地图。
          </p>
        </div>
      </div>
    </section>

    <section class="settings-section" aria-labelledby="settings-links-title">
      <h3 id="settings-links-title" class="settings-section-title">帮助与反馈</h3>
      <div class="settings-links">
        <a class="settings-link" :href="feedbackUrl" target="_blank" rel="noopener noreferrer" title="打开反馈问卷">
          <span class="setting-icon" aria-hidden="true"><MessageSquare :size="18" /></span>
          <span class="settings-link-copy">
            <span class="settings-link-title">反馈问题</span>
            <span class="settings-link-desc">报告错误或提出改进建议</span>
          </span>
          <ExternalLink :size="16" class="settings-link-arrow" aria-hidden="true" />
        </a>
        <a
          class="settings-link"
          :href="repoUrl"
          target="_blank"
          rel="noopener noreferrer"
          title="在 GitHub 上查看项目仓库"
        >
          <span class="setting-icon" aria-hidden="true"><FolderGit2 :size="18" /></span>
          <span class="settings-link-copy">
            <span class="settings-link-title">项目仓库</span>
            <span class="settings-link-desc">查看源码与版本说明</span>
          </span>
          <ExternalLink :size="16" class="settings-link-arrow" aria-hidden="true" />
        </a>
      </div>
    </section>
  </div>
</template>

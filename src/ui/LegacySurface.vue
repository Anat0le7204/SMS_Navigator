<script setup lang="ts">
import badgeUrl from "../assets/badge.png";
</script>

<template>
  <div class="app">
    <aside class="panel">
      <div class="planner">
        <div class="fields">
          <div class="field">
            <span class="dot s"></span>
            <input
              id="startInput"
              type="text"
              placeholder="起点，如 南门 / 教学楼"
              autocomplete="off"
              role="combobox"
              aria-expanded="false"
              aria-controls="suggest"
            />
            <button id="pickStart" class="icon-btn" title="在地图上选择起点" aria-label="在地图上选择起点">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">
                <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
                <circle cx="12" cy="12" r="4.2" />
              </svg>
            </button>
          </div>
          <div class="field">
            <span class="dot e"></span>
            <input
              id="endInput"
              type="text"
              placeholder="终点，如 D202 / 形体室"
              autocomplete="off"
              role="combobox"
              aria-expanded="false"
            />
            <button id="pickEnd" class="icon-btn" title="在地图上选择终点" aria-label="在地图上选择终点">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">
                <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
                <circle cx="12" cy="12" r="4.2" />
              </svg>
            </button>
          </div>
          <button id="swapBtn" class="swap" title="交换起点与终点" aria-label="交换起点与终点">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
              <path d="M7 4v13M7 17l-3-3M7 17l3-3M17 20V7M17 7l-3 3M17 7l3 3" />
            </svg>
          </button>
        </div>

        <div id="suggest" class="suggest"></div>
      </div>

      <div id="summary" class="summary"></div>
    </aside>

    <main id="mapWrap" class="map-wrap">
      <div class="map-head">
        <div class="head-actions">
          <button id="fitFloor" class="ghost" title="查看整层">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
              <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
            </svg>
            <span class="btn-label">整层</span>
          </button>
          <button id="fitRoute" class="ghost" title="查看整条路线">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
              <circle cx="6" cy="18" r="2.2" />
              <circle cx="18" cy="6" r="2.2" />
              <path d="M8 18h4a3 3 0 0 0 3-3V9" />
            </svg>
            <span class="btn-label">全程</span>
          </button>
          <button
            id="settingsBtn"
            class="ghost tool-btn settings-trigger"
            type="button"
            title="设置"
            aria-label="打开设置"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="3.1" />
              <path
                d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.65 8.86a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1.03-1.56V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9c.22.63.79 1.03 1.56 1.03H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1.03Z"
              />
            </svg>
            <span class="btn-label">设置</span>
          </button>
          <a
            class="ghost tool-btn feedback-btn"
            href="https://v.wjx.cn/vm/euhnZf9.aspx"
            target="_blank"
            rel="noopener noreferrer"
            title="反馈"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z" />
              <path d="M8 9h8M8 13h5" />
            </svg>
            <span class="btn-label">反馈</span>
          </a>
        </div>
      </div>

      <div id="rail" class="rail"></div>

      <svg id="map" xmlns="http://www.w3.org/2000/svg">
        <g id="world">
          <g id="floorLayer"></g>
          <g id="routeLayer"></g>
          <g id="markerLayer"></g>
        </g>
      </svg>

      <div class="legend">
        <div class="lg-row">
          <span class="lg"><i class="sw" style="background: #e4effc; border-color: #b9cfe9"></i>教室</span>
          <span class="lg"><i class="sw" style="background: #e6e8eb; border-color: #cbd0d7"></i>楼梯/电梯</span>
          <span class="lg"><i class="sw" style="background: #ddedea; border-color: #c2dad5"></i>卫生间</span>
          <span class="lg"><i class="sw" style="background: #2563eb; border-color: #2563eb"></i>路线</span>
        </div>
        <div class="scale"><i id="scaleBar"></i><span id="scaleText">50 米</span></div>
      </div>

      <div class="zoom">
        <button id="zoomIn" title="放大" aria-label="放大">+</button>
        <button id="zoomOut" title="缩小" aria-label="缩小">−</button>
        <button id="zoomFit" title="适应窗口" aria-label="适应窗口">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
            <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
          </svg>
        </button>
      </div>

      <div id="toast" class="toast"></div>
      <div id="pickHint" class="pick-hint">点击地图选择位置</div>
      <div id="noRoute" class="no-route"><b>暂未找到可行路线</b><span>请更换起点或终点</span></div>
      <div id="tip" class="tip"></div>
    </main>
  </div>

  <!-- 导航模式覆盖层 -->
  <div id="navLayer" class="nav-layer" aria-live="polite">
    <div id="navBanner" class="nav-banner">
      <div id="navArrow" class="nav-arrow"></div>
      <div class="nav-copy">
        <div class="nav-stepno">
          <img :src="badgeUrl" alt="" />
          深圳中学 · 第 <b id="navStepNo">1</b> 步 / 共 <b id="navStepTotal">1</b> 步
        </div>
        <div id="navText" class="nav-text">准备出发</div>
        <div id="navMeta" class="nav-meta"></div>
      </div>
      <div class="nav-side">
        <div class="nav-tools">
          <button class="nav-tool settings-trigger" type="button" title="设置" aria-label="打开设置">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="3.1" />
              <path
                d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.65 8.86a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1.03-1.56V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9c.22.63.79 1.03 1.56 1.03H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1.03Z"
              />
            </svg>
            <span>设置</span>
          </button>
          <a
            class="nav-tool feedback-btn"
            href="https://v.wjx.cn/vm/euhnZf9.aspx"
            target="_blank"
            rel="noopener noreferrer"
            title="反馈"
            aria-label="反馈"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z" />
              <path d="M8 9h8M8 13h5" />
            </svg>
            <span>反馈</span>
          </a>
        </div>
        <button id="navExit" class="nav-close" title="结束导航" aria-label="结束导航">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
          <span>结束</span>
        </button>
      </div>
    </div>

    <div class="nav-dock">
      <div class="nav-thumb">
        <div id="navThumbMap" style="width: 100%; height: 100%"></div>
        <div id="navThumbCap" class="nav-thumb-cap"></div>
      </div>
      <div class="nav-info">
        <div class="nav-kicker">当前路段</div>
        <div id="navRemain" class="nav-remain">剩余 -- 米</div>
        <div id="navHint" class="nav-hint">点击“下一步”查看后续指引</div>
        <div class="nav-bar"><i id="navBar" style="width: 0%"></i></div>
      </div>
      <div class="nav-actions">
        <button id="navPrev" class="nav-btn">上一步</button>
        <button id="navNext" class="nav-btn primary">下一步</button>
      </div>
    </div>
  </div>

  <!-- 移动端路线预览：全屏地图 + 顶部起终点 + 底部可折叠路线卡 -->
  <section id="mPreview" class="m-preview" aria-label="路线预览" aria-hidden="true">
    <div id="mTop" class="m-top">
      <button id="mBack" class="m-icon" type="button" aria-label="返回搜索">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M15 18l-6-6 6-6" />
        </svg>
      </button>
      <div class="m-ends">
        <button id="mStartRow" class="m-end" type="button" aria-label="修改起点">
          <i class="s"></i><b id="mStartName">起点</b>
        </button>
        <button id="mEndRow" class="m-end" type="button" aria-label="修改终点">
          <i class="e"></i><b id="mEndName">终点</b>
        </button>
      </div>
      <button id="mSwap" class="m-icon" type="button" aria-label="交换起点与终点" title="交换起点与终点">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.9"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M7 20V5M7 5L4 8M7 5l3 3M17 4v15M17 19l3-3M17 19l-3-3" />
        </svg>
      </button>
    </div>

    <div class="m-tools">
      <button class="ghost tool-btn settings-trigger" type="button" title="设置" aria-label="打开设置">
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="3.1" />
          <path
            d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.65 8.86a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1.03-1.56V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9c.22.63.79 1.03 1.56 1.03H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1.03Z"
          />
        </svg>
        <span class="btn-label">设置</span>
      </button>
      <a
        class="ghost tool-btn feedback-btn"
        href="https://v.wjx.cn/vm/euhnZf9.aspx"
        target="_blank"
        rel="noopener noreferrer"
        title="反馈"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z" />
          <path d="M8 9h8M8 13h5" />
        </svg>
        <span class="btn-label">反馈</span>
      </a>
    </div>

    <div id="mSheet" class="m-sheet">
      <div id="mPeek" class="m-peek">
        <button
          id="mGrab"
          class="m-grab"
          type="button"
          aria-label="展开路线详情"
          aria-expanded="false"
          aria-controls="mDetail"
        >
          <i></i>
        </button>
        <div id="mSum" class="m-sum"></div>
        <div class="m-actions">
          <button id="mDetailBtn" class="m-detail-btn" type="button" aria-expanded="false" aria-controls="mDetail">
            <span>路线详情</span><b id="mStepCount">0 步</b>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M6 15l6-6 6 6" />
            </svg>
          </button>
          <button id="mStartNav" class="m-start-btn" type="button">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M8 5.5v13a1 1 0 0 0 1.54.84l10-6.5a1 1 0 0 0 0-1.68l-10-6.5A1 1 0 0 0 8 5.5z" />
            </svg>
            开始导航
          </button>
        </div>
      </div>
      <div id="mDetail" class="m-detail">
        <div class="m-detail-head">
          <b>路线详情</b><span id="mDetailMeta"></span>
          <button id="mCollapse" class="m-collapse" type="button">
            收起
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
        </div>
        <div id="mSteps" class="m-steps"></div>
      </div>
    </div>
  </section>
</template>

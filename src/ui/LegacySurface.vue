<template>
  <div class="app">
    <main id="mapWrap" class="map-wrap">
      <svg id="map" xmlns="http://www.w3.org/2000/svg">
        <g id="world">
          <g id="floorLayer"></g>
          <g id="routeLayer"></g>
          <g id="markerLayer"></g>
        </g>
      </svg>

      <div id="rail" class="rail" role="group" aria-label="楼层切换"></div>

      <div class="map-controls" role="group" aria-label="地图控制">
        <div class="map-control-group" role="group" aria-label="缩放地图">
          <button id="zoomIn" class="map-control-btn" type="button" title="放大" aria-label="放大">+</button>
          <button id="zoomOut" class="map-control-btn" type="button" title="缩小" aria-label="缩小">−</button>
          <button id="zoomFit" class="map-control-btn" type="button" title="适应窗口" aria-label="适应窗口">
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.9"
              aria-hidden="true"
            >
              <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
            </svg>
          </button>
        </div>
        <span class="map-control-divider" aria-hidden="true"></span>
        <div class="map-control-group" role="group" aria-label="取景">
          <button id="fitFloor" class="map-control-btn" type="button" title="查看整层" aria-label="查看整层">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.9"
              aria-hidden="true"
            >
              <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
            </svg>
          </button>
          <button id="fitRoute" class="map-control-btn" type="button" title="查看整条路线" aria-label="查看整条路线">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.9"
              aria-hidden="true"
            >
              <circle cx="6" cy="18" r="2.2" />
              <circle cx="18" cy="6" r="2.2" />
              <path d="M8 18h4a3 3 0 0 0 3-3V9" />
            </svg>
          </button>
        </div>
      </div>

      <div class="legend">
        <div class="lg-row">
          <span class="lg"><i class="sw" style="background: #e4effc; border-color: #b9cfe9"></i>教室</span>
          <span class="lg"><i class="sw" style="background: #e6e8eb; border-color: #cbd0d7"></i>楼梯/电梯</span>
          <span class="lg"><i class="sw" style="background: #ddedea; border-color: #c2dad5"></i>卫生间</span>
          <span class="lg"><i class="sw" style="background: #2563eb; border-color: #2563eb"></i>路线</span>
        </div>
        <div class="scale"><i id="scaleBar"></i><span id="scaleText">50 米</span></div>
      </div>

      <div id="toast" class="toast" role="status" aria-live="polite"></div>
      <div id="pickHint" class="pick-hint">点击地图选择位置</div>
      <div id="noRoute" class="no-route"><b>暂未找到可行路线</b><span>请更换起点或终点</span></div>
      <div id="tip" class="tip"></div>
    </main>
  </div>
</template>

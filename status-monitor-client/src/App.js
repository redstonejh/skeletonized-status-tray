import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ConfigProvider, theme } from 'antd';
import { SettingOutlined, ArrowLeftOutlined, UpOutlined, ReloadOutlined, CloseOutlined } from '@ant-design/icons';
import StatusPanel from './components/StatusPanel';
import Settings from './components/Settings';
import { useStatusStore, useSettingsStore } from './store';

// Map live status + connection state → the visual accent used for the
// panel tint and the header dot. grey/black connection states are neutral
// (no status color), per the reference's frosted-glass treatment.
export function resolveAccent(connectionState, status) {
  if (connectionState === 'black' || connectionState === 'grey') return 'neutral';
  if (status === 'green') return 'green';
  if (status === 'yellow') return 'amber';
  if (status === 'red') return 'red';
  return 'neutral';
}

export default function App() {
  const [view, setView] = useState('status'); // 'status' | 'settings'
  const [refreshing, setRefreshing] = useState(false);
  const [revealing, setRevealing] = useState(false);
  const [anchorEdge, setAnchorEdge] = useState('bottom');
  const setStatus = useStatusStore((s) => s.setStatus);
  const setConnectionState = useStatusStore((s) => s.setConnectionState);
  const setSettings = useSettingsStore((s) => s.setSettings);
  const setPopoverMode = useStatusStore((s) => s.setPopoverMode);
  const connectionState = useStatusStore((s) => s.connectionState);
  const status = useStatusStore((s) => s.status);
  const popoverMode = useStatusStore((s) => s.popoverMode);
  const panelRef = useRef(null);

  const accent = resolveAccent(connectionState, status);
  const isExpanded = popoverMode === 'expanded';
  const openDashboard = () => {
    window.electron?.openDashboard?.();
  };
  const handlePointerEnter = () => {
    window.electron?.pointerEntered?.();
  };
  const handlePointerLeave = () => {
    window.electron?.pointerLeft?.();
  };
  const pinPopover = () => {
    window.electron?.pinPopover?.();
  };
  const refreshStatus = async () => {
    setRefreshing(true);
    try {
      const result = await window.electron?.refreshStatus?.();
      if (result?.status) setStatus(result.status);
      if (result?.connectionState) setConnectionState(result.connectionState);
    } finally {
      setRefreshing(false);
    }
  };
  const hidePopover = () => {
    window.electron?.hidePopover?.();
  };

  // Load initial state from main process
  useEffect(() => {
    window.electron?.getStatus().then(({ status, connectionState }) => {
      if (status) setStatus(status);
      setConnectionState(connectionState);
    });
    window.electron?.getSettings().then((s) => {
      if (s) setSettings(s);
    });
  }, []);

  // Subscribe to live MQTT pushes and connection state changes
  useEffect(() => {
    window.electron?.onStatus((payload) => setStatus(payload));
    window.electron?.onConnection((state) => setConnectionState(state));
    window.electron?.onPopoverMode((mode) => {
      setPopoverMode(mode);
      if (mode === 'peek') setView('status');
    });
    window.electron?.onAnchorEdge?.((edge) => setAnchorEdge(edge));
  }, []);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return undefined;

    const reportSize = () => {
      window.electron?.resizeContent?.({
        width: Math.ceil(panel.scrollWidth),
        height: Math.ceil(panel.scrollHeight),
      });
    };

    reportSize();
    const observer = new ResizeObserver(reportSize);
    observer.observe(panel);
    return () => observer.disconnect();
  }, [popoverMode, view, status, connectionState]);

  useEffect(() => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => window.electron?.rendererReady?.());
    });
  }, []);

  useEffect(() => {
    if (!isExpanded) {
      setRevealing(false);
      return undefined;
    }
    setRevealing(true);
    const fallback = setTimeout(() => setRevealing(false), 240);
    return () => clearTimeout(fallback);
  }, [isExpanded, anchorEdge]);

  return (
    <ConfigProvider
      theme={{
        algorithm: theme.darkAlgorithm,
        token: {
          colorPrimary: '#5de2a0',
          borderRadius: 11,
          // Fully transparent antd surfaces so nothing paints an opaque box
          // over the frosted panel.
          colorBgContainer: 'rgba(255,255,255,0.07)',
          colorBgElevated: 'rgba(40,40,46,0.92)',
          colorBgBase: 'transparent',
        },
      }}
    >
      <div
        ref={panelRef}
        className={`panel ${popoverMode} edge-${anchorEdge}${revealing ? ' revealing' : ''}`}
        onPointerEnter={handlePointerEnter}
        onPointerMove={popoverMode === 'peek' ? handlePointerEnter : undefined}
        onPointerLeave={handlePointerLeave}
        onPointerDownCapture={pinPopover}
        onAnimationEnd={() => setRevealing(false)}
        onTransitionEnd={() => setRevealing(false)}
      >
        <div className={`tint ${accent}`} />

        {isExpanded && (
          <>
            <button
              className="dashboard-bar"
              onClick={openDashboard}
              title="Open dashboard"
              aria-label="Open dashboard"
            >
              <UpOutlined />
            </button>
            <div className="head">
              <div className="brand">
                <span className={`dot ${accent}`} />
                Status Monitor
              </div>
              <div className="head-actions">
                <button
                  className="icon-btn"
                  onClick={() => setView(view === 'status' ? 'settings' : 'status')}
                  title={view === 'status' ? 'Settings' : 'Back'}
                  aria-label={view === 'status' ? 'Settings' : 'Back'}
                >
                  {view === 'status' ? <SettingOutlined /> : <ArrowLeftOutlined />}
                </button>
                <button
                  className="icon-btn"
                  onClick={refreshStatus}
                  title="Refresh"
                  aria-label="Refresh"
                  disabled={refreshing}
                >
                  <ReloadOutlined className={refreshing ? 'spin' : ''} />
                </button>
                <button
                  className="icon-btn"
                  onClick={hidePopover}
                  title="Close"
                  aria-label="Close"
                >
                  <CloseOutlined />
                </button>
              </div>
            </div>
          </>
        )}

        <div className={`panel-scroll ${isExpanded ? 'content-reveal' : ''}`}>
          {view === 'status' || !isExpanded
            ? <StatusPanel mode={popoverMode} />
            : <Settings onSaved={() => setView('status')} />}
        </div>
      </div>
    </ConfigProvider>
  );
}

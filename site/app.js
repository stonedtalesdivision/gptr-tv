// ==========================================================================
// GPTR TV - Core Application Engine
// Full Live TV Channels, Movies (VOD), TV Series, Cricket, Bigg Boss & Music
// ==========================================================================

// Global Application Controller Object
// Global Application Controller Object
window.GPTR_APP = {
  state: {
    currentTab: "home",
    channels: [...(window.GPTR_UNLOCKED_CHANNELS || window.GPTR_DATA?.channels || [])],
    movies: [...(window.GPTR_UNLOCKED_MOVIES || window.GPTR_DATA?.movies || [])],
    series: [...(window.GPTR_UNLOCKED_SERIES || window.GPTR_DATA?.series || [])],
    favorites: JSON.parse(localStorage.getItem("gptrtv_favs") || "[]"),
    activeCategory: "All",
    activeMovieGenre: "All",
    currentChannelIndex: 0,
    currentVideoItem: null,
    hls: null,
    aspectRatioIndex: 0,
    aspectRatios: ["contain", "cover", "fill"],
    userPlaylists: JSON.parse(localStorage.getItem("gptrtv_playlists") || "[]"),
    accessCodes: JSON.parse(localStorage.getItem("gptrtv_access_codes") || "[]"),
    activeCode: localStorage.getItem("gptrtv_active_code") || "",
    session: (() => {
      try {
        const saved = JSON.parse(localStorage.getItem("gptrtv_session") || "null");
        if (!saved || typeof saved !== "object") return null;
        const { xtreamUsername, xtreamPassword, ...safeSession } = saved;
        return safeSession;
      } catch {
        return null;
      }
    })(),
    liveCategories: window.GPTR_CATEGORIES || [],
    liveCurrentPage: 1,
    livePageSize: 60,
    isLoadingCatalog: false,
    // Music
    currentTrack: window.GPTR_DATA?.music?.trending?.[0] || null,
    isPlayingMusic: false,
    audioElement: new Audio(),
    currentLyricIndex: 0,
    theme: localStorage.getItem("gptrtv_theme") || "default"
  }
};

// Use provider-supplied catalogues when available.
if (typeof window !== "undefined") {
  if (window.GPTR_UNLOCKED_CHANNELS && window.GPTR_UNLOCKED_CHANNELS.length > 0) {
    window.GPTR_APP.state.channels = window.GPTR_UNLOCKED_CHANNELS;
  }
  if (window.GPTR_CATEGORIES && window.GPTR_CATEGORIES.length > 0) {
    window.GPTR_APP.state.liveCategories = window.GPTR_CATEGORIES;
  }
  if (window.GPTR_UNLOCKED_MOVIES && window.GPTR_UNLOCKED_MOVIES.length > 0) {
    window.GPTR_APP.state.movies = window.GPTR_UNLOCKED_MOVIES;
  }
  if (window.GPTR_UNLOCKED_SERIES && window.GPTR_UNLOCKED_SERIES.length > 0) {
    window.GPTR_APP.state.series = window.GPTR_UNLOCKED_SERIES;
  }
}


function escapeQuotes(str) {
  if (!str) return "";
  return String(str).replace(/'/g, "\\'").replace(/"/g, "&quot;");
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function safeMediaImageUrl(value, fallback = "img/logo.png") {
  const url = String(value ?? "").trim();
  if (!url) return fallback;
  if (/^(https?:\/\/|\/|\.\/|\.\.\/|data:image\/(?:png|jpeg|gif|webp);base64,)/i.test(url)) return url;
  return fallback;
}

function renderMediaCards(container, items, type) {
  if (!container) return;
  const isSeries = type === "series";
  container.innerHTML = items.map((item, index) => {
    const title = escapeHtml(item.title);
    const poster = escapeHtml(safeMediaImageUrl(item.poster));
    const rating = item.rating && item.rating !== "N/A"
      ? `<div class="media-rating">★ ${escapeHtml(item.rating)}</div>`
      : "";
    const subtitle = isSeries
      ? (item.seasonsCount ? `${escapeHtml(item.seasonsCount)} Seasons` : "TV Series")
      : escapeHtml(item.year || "");
    const genre = escapeHtml(item.genre || "");
    return `
      <div class="media-card" data-media-index="${index}" tabindex="0" role="button" aria-label="Open ${title}">
        <div class="media-poster-wrap">
          <img class="media-poster" src="${poster}" alt="${title}" loading="lazy" onerror="this.onerror=null;this.src='img/logo.png'">
          ${rating}
          <div class="media-overlay">
            <div class="play-circle"><svg viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg></div>
          </div>
        </div>
        <div class="media-info">
          <h4 class="media-title">${title}</h4>
          <div class="media-sub"><span>${subtitle}</span><span>${genre}</span></div>
        </div>
      </div>
    `;
  }).join("");

  container.querySelectorAll("[data-media-index]").forEach(card => {
    const openDetails = () => {
      const item = items[Number(card.dataset.mediaIndex)];
      if (item) window.openDetailModal(item, type);
    };
    card.addEventListener("click", openDetails);
    card.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openDetails();
      }
    });
  });
}

// Top-level Global Helper Handlers
window.switchTab = function(tabId) {
  const s = window.GPTR_APP.state;
  s.currentTab = tabId;

  document.querySelectorAll(".nav-item, .top-tab-item, .bottom-nav-item").forEach(item => {
    item.classList.toggle("active", item.getAttribute("data-tab") === tabId);
  });

  document.querySelectorAll(".content-view").forEach(view => {
    view.classList.toggle("active", view.id === `view-${tabId}`);
  });

  // Mobile sidebar and backdrop close
  document.querySelector(".sidebar")?.classList.remove("open");
  document.getElementById("sidebarBackdrop")?.classList.remove("active");
  if (typeof setMobileSidebarOpen === "function") setMobileSidebarOpen(false);
  window.scrollTo({ top: 0, behavior: "smooth" });

  const activeSearchQuery = (document.getElementById("globalSearch")?.value || "").trim();

  if (tabId === "live") {
    renderLiveChannels(s.activeCategory || "All", activeSearchQuery);
  } else if (tabId === "movies") {
    if (activeSearchQuery && typeof window.performGlobalSearch === "function") {
      window.performGlobalSearch(activeSearchQuery);
    } else {
      renderMovies(s.activeMovieGenre || "All");
    }
  } else if (tabId === "series") {
    if (activeSearchQuery && typeof window.performGlobalSearch === "function") {
      window.performGlobalSearch(activeSearchQuery);
    } else {
      renderSeries(s.activeSeriesGenre || "All");
    }
  } else if (tabId === "sports") {
    renderCricketSection(activeSearchQuery);
  } else if (tabId === "bigboss") {
    renderBiggBoss();
  } else if (tabId === "music") {
    renderMusicSection(activeSearchQuery);
  } else if (tabId === "codes") {
    renderAccessCodes();
  }
};

window.showPlayerStatus = function(msg, isError = false, showActions = false) {
  const overlay = document.getElementById("playerStatusOverlay");
  const container = document.getElementById("videoContainer");
  const text = document.getElementById("playerStatusMsg");
  const actions = document.getElementById("playerStatusActions");
  const spinner = overlay ? overlay.querySelector(".player-spinner") : null;

  if (!overlay || !text) return;
  container?.classList.add("is-buffering");
  overlay.classList.remove("hidden");
  overlay.classList.add("active");
  text.textContent = msg;

  if (isError) {
    if (spinner) spinner.style.display = "none";
    if (actions) actions.style.display = "flex";
  } else {
    if (spinner) spinner.style.display = "block";
    if (actions) actions.style.display = showActions ? "flex" : "none";
  }
};

window.hidePlayerStatus = function() {
  const overlay = document.getElementById("playerStatusOverlay");
  const container = document.getElementById("videoContainer");
  container?.classList.remove("is-buffering");
  if (overlay) {
    overlay.classList.add("hidden");
    overlay.classList.remove("active");
  }
};

window.showUnmuteBanner = function() {
  const btn = document.getElementById("unmuteBannerBtn");
  if (btn) btn.style.display = "flex";
};

window.hideUnmuteBanner = function() {
  const btn = document.getElementById("unmuteBannerBtn");
  if (btn) btn.style.display = "none";
};

window.unmuteVideo = function() {
  const video = document.getElementById("mainVideoPlayer");
  if (video) {
    video.muted = false;
    video.volume = 1.0;
    video.play().catch(e => console.log(e));
  }
  window.hideUnmuteBanner();
};


window.openVideoPlayer = function(item, engine = null) {
  const s = window.GPTR_APP.state;
  s.currentVideoItem = item;

  const modal = document.getElementById("videoPlayerModal");
  if (!modal) return;
  modal.classList.add("active");

  const title = document.getElementById("osdChannelTitle");
  const epg = document.getElementById("osdChannelEpg");
  const logo = document.getElementById("osdChannelLogo");
  const video = document.getElementById("mainVideoPlayer");
  const engineBtn = document.getElementById("osdEngineBtn");

  if (title) title.textContent = item.title;
  if (epg) epg.textContent = item.epg || "";
  if (logo) logo.src = item.logo || "img/logo.png";

  renderChannelDrawer();
  window.showPlayerStatus(`Connecting to ${item.title}...`);

  // Clean up any previously running watchdog timer
  if (s.streamWatchdogTimer) {
    clearTimeout(s.streamWatchdogTimer);
    s.streamWatchdogTimer = null;
  }
  if (s.bufferingTimeout) {
    clearTimeout(s.bufferingTimeout);
    s.bufferingTimeout = null;
  }

  // Clean up any previously running players
  if (s.mpegtsPlayer) {
    try {
      s.mpegtsPlayer.pause();
      s.mpegtsPlayer.unload();
      s.mpegtsPlayer.detachMediaElement();
      s.mpegtsPlayer.destroy();
    } catch (e) {
      console.warn("mpegts destroy:", e);
    }
    s.mpegtsPlayer = null;
  }
  if (s.hls) {
    try {
      s.hls.destroy();
    } catch (e) {
      console.warn("hls destroy:", e);
    }
    s.hls = null;
  }

  video.pause();
  video.removeAttribute("src");
  video.load();

  window.hideUnmuteBanner();

  // Attach status and error handlers on the HTML5 video element
  video.onloadeddata = () => {
    console.log("[VIDEO] First frame data arrived!");
    window.hidePlayerStatus();
    if (s.streamWatchdogTimer) {
      clearTimeout(s.streamWatchdogTimer);
      s.streamWatchdogTimer = null;
    }
    video.play().catch(e => {
      console.warn("[AUTOPLAY BLOCKED] Retrying muted:", e);
      video.muted = true;
      video.play().catch(err => console.error("Muted play failed:", err));
      window.showUnmuteBanner();
    });
  };

  video.oncanplay = () => {
    window.hidePlayerStatus();
    if (s.streamWatchdogTimer) {
      clearTimeout(s.streamWatchdogTimer);
      s.streamWatchdogTimer = null;
    }
    if (video.paused) {
      video.play().catch(e => {
        video.muted = true;
        video.play().catch(err => console.error(err));
        window.showUnmuteBanner();
      });
    }
  };

  video.onplaying = () => {
    window.hidePlayerStatus();
    if (s.streamWatchdogTimer) {
      clearTimeout(s.streamWatchdogTimer);
      s.streamWatchdogTimer = null;
    }
    const playBtn = document.getElementById("osdPlayBtn");
    if (playBtn) playBtn.textContent = "⏸ Pause";
  };

  video.ontimeupdate = () => {
    if (video.currentTime > 0.05) {
      window.hidePlayerStatus();
      if (s.streamWatchdogTimer) {
        clearTimeout(s.streamWatchdogTimer);
        s.streamWatchdogTimer = null;
      }
    }
  };

  video.onwaiting = () => {
    if (video.currentTime > 0.5 && !video.paused) {
      if (s.bufferingTimeout) clearTimeout(s.bufferingTimeout);
      s.bufferingTimeout = setTimeout(() => {
        if (video.readyState < 3 && !video.paused) {
          window.showPlayerStatus("Buffering live feed...");
        }
      }, 1500);
    }
  };

  video.onerror = () => {
    console.warn("Video element error:", video.error);
    window.showPlayerStatus("Stream connection error. Click Retry to reconnect.", true, true);
  };

  const streamUrl = item.streamUrl || "";
  const isMovie = streamUrl.includes("/stream/movie/") || streamUrl.includes("/stream/series/") || streamUrl.endsWith(".mp4") || streamUrl.endsWith(".mkv");
  const container = document.getElementById("videoContainer");
  const timeDisp = document.getElementById("osdTimeDisplay");
  const bar = document.getElementById("osdProgressBar");

  container?.classList.toggle("is-live", !isMovie);
  if (bar) bar.value = 0;
  if (timeDisp) timeDisp.textContent = isMovie ? "00:00 / 00:00" : "";

  if (isMovie) {
    if (engineBtn) engineBtn.textContent = "🎬 VOD";
    s.currentEngine = "vod";
    video.src = streamUrl;
    video.play().catch(e => console.log("Movie play:", e));
    showOSD();
    return;
  }

  // Extract stream ID for live IPTV
  const streamId = item.stream_id || (streamUrl.match(/\/live\/(\d+)/) || [])[1] || (item.channelId && item.channelId.replace("xtream_", ""));
  const tsUrl = streamId ? `/stream/live/${streamId}.ts` : (item.directUrl || streamUrl);
  const isExternalHls = streamUrl.includes(".m3u8") && !streamId;

  // For live IPTV, default to mpegts (rock-solid, 0% CPU); allow HLS only when specifically chosen
  let chosenEngine = engine;
  if (!chosenEngine) {
    chosenEngine = isExternalHls ? "hls" : "mpegts";
  }
  s.currentEngine = chosenEngine;

  const segTs = document.getElementById("segEngineMpegts");
  const segHls = document.getElementById("segEngineHls");
  if (segTs) segTs.classList.toggle("active", chosenEngine === "mpegts");
  if (segHls) segHls.classList.toggle("active", chosenEngine === "hls");
  window.updatePlayerDiagnostics();
  if (document.getElementById('wakeLockToggle')?.checked) {
    window.toggleWakeLock(true);
  }

  if (chosenEngine === "mpegts" && window.mpegts && window.mpegts.isSupported()) {
    if (engineBtn) engineBtn.textContent = "⚡ TS";
    window.showPlayerStatus("📡 Connecting live feed... (Acquiring stream)");

    try {
      const player = window.mpegts.createPlayer({
        type: 'mpegts',
        isLive: true,
        url: tsUrl
      }, {
        enableWorker: false,
        lazyLoad: false,
        enableStashBuffer: true,
        stashInitialSize: 512 * 1024, // 512KB healthy initial buffer prevents startup stutter
        liveBufferLatencyChasing: false, // CRITICAL: false guarantees buttery smooth broadcast playback without micro-stutters or speed jumps!
        autoCleanupSourceBuffer: true,
        autoCleanupMaxBackwardDuration: 120,
        autoCleanupMinBackwardDuration: 60,
        fixAudioTimestampGap: true,
        accurateSeek: false
      });

      s.mpegtsPlayer = player;
      player.attachMediaElement(video);
      player.load();
      const p = player.play();
      if (p && p.catch) {
        p.catch(err => {
          console.warn("[AUTOPLAY] Retrying muted:", err);
          video.muted = true;
          player.play().catch(e => console.log(e));
          window.showUnmuteBanner();
        });
      }

      // Auto-recovery watchdog: give cold-starting satellite feeds up to 25s
      s.streamWatchdogTimer = setTimeout(() => {
        if (video.currentTime <= 0.05 && s.currentEngine === "mpegts") {
          console.warn("[STREAM WATCHDOG] MPEG-TS did not start; trying HLS fallback.");
          if ((window.Hls && window.Hls.isSupported()) || video.canPlayType("application/vnd.apple.mpegurl")) {
            window.showPlayerStatus("MPEG-TS is taking too long. Switching to HLS…");
            window.openVideoPlayer(s.currentVideoItem, "hls");
          } else {
            window.showPlayerStatus("Connection timed out. Check the stream or try another channel.", true, true);
          }
        }
      }, 25000);

      player.on(window.mpegts.Events.ERROR, (errType, errDetail, errInfo) => {
        console.warn("[MPEGTS Notice]", errType, errDetail, errInfo);
        if (errType === window.mpegts.ErrorTypes.MEDIA_ERROR) {
          console.log("[MPEGTS] Media decode hiccup, calling recoverMediaError()...");
          try {
            player.recoverMediaError();
          } catch (e) {
            console.warn("recoverMediaError failed:", e);
          }
        } else if (errType === window.mpegts.ErrorTypes.NETWORK_ERROR) {
          console.warn("[MPEGTS] Network hiccup from upstream, auto-reconnecting TS stream...");
          window.showPlayerStatus("Stream interrupted. Reconnecting feed...");
          setTimeout(() => {
            if (s.currentVideoItem && s.currentEngine === "mpegts") {
              window.openVideoPlayer(s.currentVideoItem, "mpegts");
            }
          }, 1500);
        }
      });
    } catch (e) {
      console.error("MPEGTS Init exception:", e);
      window.showPlayerStatus("Player initialization error. Click Retry.", true, true);
    }
  } else if (window.Hls && window.Hls.isSupported() && !(video.canPlayType("application/vnd.apple.mpegurl") && /iPhone|iPad|iPod/i.test(navigator.userAgent))) {
    s.currentEngine = "hls";
    if (engineBtn) engineBtn.textContent = "📡 HLS";
    window.showPlayerStatus("📡 Connecting via HLS Transmuxer... (Buffering)");

    const hlsUrl = streamId ? `/stream/hls/${streamId}/index.m3u8` : streamUrl;
    const hls = new window.Hls({
      enableWorker: true,
      lowLatencyMode: false,
      backBufferLength: 30,
      maxBufferLength: 45,
      maxMaxBufferLength: 90,
      maxBufferHole: 1,
      liveSyncDurationCount: 4,
      liveMaxLatencyDurationCount: 12,
      startFragPrefetch: true,
      capLevelToPlayerSize: true,
      manifestLoadingTimeOut: 20000,
      manifestLoadingMaxRetry: 8,
      manifestLoadingRetryDelay: 1000,
      manifestLoadingMaxRetryTimeout: 12000,
      fragLoadingTimeOut: 20000,
      fragLoadingMaxRetry: 10,
      fragLoadingRetryDelay: 1000,
      fragLoadingMaxRetryTimeout: 15000
    });
    s.hls = hls;
    hls.loadSource(hlsUrl);
    hls.attachMedia(video);
    hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
      video.play().catch(e => {
        video.muted = true;
        video.play().catch(err => console.log(err));
        window.showUnmuteBanner();
      });
    });
    hls.on(window.Hls.Events.ERROR, (event, data) => {
      console.warn("[HLS Error]", data);
      if (data.fatal) {
        if (data.type === window.Hls.ErrorTypes.NETWORK_ERROR) {
          hls.startLoad();
        } else if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
        } else {
          window.showPlayerStatus("Stream error from upstream server. Click Retry.", true, true);
        }
      }
    });
  } else if (video.canPlayType("application/vnd.apple.mpegurl") && (isExternalHls || streamId)) {
    // Safari/iOS supports HLS natively even when MediaSource-based HLS.js is unavailable.
    s.currentEngine = "native-hls";
    if (engineBtn) engineBtn.textContent = "🍎 Native HLS";
    if (segTs) segTs.classList.remove("active");
    if (segHls) segHls.classList.add("active");
    window.updatePlayerDiagnostics();
    video.src = isExternalHls ? streamUrl : `/stream/live/${streamId}.m3u8`;
    video.play().catch(err => {
      console.warn("[NATIVE HLS] Autoplay blocked:", err);
      video.muted = true;
      video.play().catch(console.warn);
      window.showUnmuteBanner();
    });
  } else {
    s.currentEngine = "direct";
    if (engineBtn) engineBtn.textContent = "🌐 Direct";
    video.src = tsUrl;
    video.play().catch(e => {
      console.warn("[DIRECT] Playback failed:", e);
      window.showPlayerStatus("This browser cannot play this stream format. Try switching the player engine.", true, true);
    });
  }

  // A single startup watchdog covers HLS.js and native HLS. Never leave
  // the user staring at an endless spinner when no media data arrives.
  if (s.currentEngine === "hls" || s.currentEngine === "native-hls") {
    s.streamWatchdogTimer = setTimeout(() => {
      if (s.currentVideoItem && video.readyState < 2 && video.currentTime <= 0.05) {
        console.warn("[STREAM WATCHDOG] HLS produced no playable media data.");
        window.showPlayerStatus("This channel has not delivered playable video. Retry or switch channel.", true, true);
      }
    }, 30000);
  }

  showOSD();
};

window.togglePlayerEngine = function() {
  const s = window.GPTR_APP.state;
  if (!s.currentVideoItem) return;
  const newEngine = s.currentEngine === "mpegts" ? "hls" : "mpegts";
  window.openVideoPlayer(s.currentVideoItem, newEngine);
};

window.retryCurrentStream = function() {
  const s = window.GPTR_APP.state;
  if (!s.currentVideoItem) return;
  window.openVideoPlayer(s.currentVideoItem, s.currentEngine || "mpegts");
};

window.playPrevChannel = function() {
  const s = window.GPTR_APP.state;
  if (!s.channels || s.channels.length === 0) return;
  s.currentChannelIndex = (s.currentChannelIndex - 1 + s.channels.length) % s.channels.length;
  const prevCh = s.channels[s.currentChannelIndex];
  if (prevCh) {
    window.openVideoPlayer({
      title: prevCh.name,
      epg: prevCh.category,
      logo: prevCh.logo,
      streamUrl: prevCh.streamUrl,
      directUrl: prevCh.directUrl || '',
      channelId: prevCh.id,
      stream_id: prevCh.stream_id || ''
    });
  }
};

window.playNextChannel = function() {
  const s = window.GPTR_APP.state;
  if (!s.channels || s.channels.length === 0) return;
  s.currentChannelIndex = (s.currentChannelIndex + 1) % s.channels.length;
  const nextCh = s.channels[s.currentChannelIndex];
  if (nextCh) {
    window.openVideoPlayer({
      title: nextCh.name,
      epg: nextCh.category,
      logo: nextCh.logo,
      streamUrl: nextCh.streamUrl,
      directUrl: nextCh.directUrl || '',
      channelId: nextCh.id,
      stream_id: nextCh.stream_id || ''
    });
  }
};

window.closeVideoPlayer = function() {
  const s = window.GPTR_APP.state;
  window.hideUnmuteBanner();
  window.closePlayerSettings();
  window.toggleWakeLock(false);
  if (s.streamConnectTimer) clearTimeout(s.streamConnectTimer);
  if (s.streamWatchdogTimer) {
    clearTimeout(s.streamWatchdogTimer);
    s.streamWatchdogTimer = null;
  }
  if (s.mpegtsPlayer) {
    try {
      s.mpegtsPlayer.pause();
      s.mpegtsPlayer.unload();
      s.mpegtsPlayer.detachMediaElement();
      s.mpegtsPlayer.destroy();
    } catch (e) {}
    s.mpegtsPlayer = null;
  }
  if (s.hls) {
    try {
      s.hls.destroy();
    } catch (e) {}
    s.hls = null;
  }
  const video = document.getElementById("mainVideoPlayer");
  if (video) {
    video.pause();
    video.removeAttribute("src");
    video.load();
  }
  window.hidePlayerStatus();
  document.getElementById("videoContainer")?.classList.remove("is-buffering", "is-live");
  document.getElementById("videoPlayerModal")?.classList.remove("active");
  document.getElementById("channelDrawer")?.classList.remove("open");
};

window.openDetailModal = function(item, type) {
  const modal = document.getElementById("detailModal");
  if (!modal) return;

  const hero = document.getElementById("detailHero");
  const title = document.getElementById("detailTitle");
  const meta = document.getElementById("detailMeta");
  const syn = document.getElementById("detailSynopsis");
  const cast = document.getElementById("detailCast");
  const epContainer = document.getElementById("detailEpisodes");
  const playBtn = document.getElementById("detailPlayBtn");

  if (hero) hero.style.backgroundImage = `url('${item.backdrop || item.poster}')`;
  if (title) title.textContent = item.title;
  if (syn) syn.textContent = item.synopsis;

  if (type === "movie") {
    if (meta) meta.textContent = `${item.year} • ${item.duration} • ★ ${item.rating} • ${item.genre}`;
    if (cast) cast.textContent = `Director: ${item.director} | Cast: ${item.cast}`;
    if (epContainer) epContainer.style.display = "none";
    if (playBtn) {
      playBtn.onclick = () => {
        closeDetailModal();
        window.openVideoPlayer({
          title: item.title,
          epg: `${item.year} • ${item.genre}`,
          logo: item.poster,
          streamUrl: item.streamUrl
        });
      };
    }
  } else {
    // TV Series
    if (meta) meta.textContent = `${item.seasonsCount || 1} Seasons • ★ ${item.rating || 8.0} • ${item.genre || 'Series'}`;
    if (cast) cast.textContent = item.synopsis || item.description || "";
    if (epContainer) {
      epContainer.style.display = "block";
      const renderEpisodesList = () => {
        const s1 = item.seasons?.[0];
        if (s1 && s1.episodes && s1.episodes.length > 0) {
          epContainer.innerHTML = `
            <h4 style="margin-bottom: 12px; font-weight: 700;">Season ${escapeHtml(s1.seasonNumber || 1)} Episodes (${s1.episodes.length})</h4>
            <div class="episodes-list">
              ${s1.episodes.map((ep, index) => `
                <button type="button" class="episode-item" data-episode-index="${index}" style="width:100%;text-align:left;">
                  <div>
                    <strong>E${escapeHtml(ep.episodeNumber)}. ${escapeHtml(ep.title)}</strong>
                    <div style="font-size: 0.8rem; color: var(--text-muted); margin-top: 2px;">${escapeHtml(ep.duration || '45m')} ${ep.overview ? '• ' + escapeHtml(ep.overview) : ''}</div>
                  </div>
                  <span class="btn-primary" style="padding: 6px 14px; font-size: 0.8rem;">▶ Play</span>
                </button>
              `).join("")}
            </div>
          `;
          epContainer.querySelectorAll("[data-episode-index]").forEach(button => {
            button.addEventListener("click", () => {
              const episode = s1.episodes[Number(button.dataset.episodeIndex)];
              if (!episode) return;
              closeDetailModal();
              window.openVideoPlayer({
                title: `${item.title} E${episode.episodeNumber}: ${episode.title}`,
                epg: "TV Episode",
                logo: safeMediaImageUrl(item.poster),
                streamUrl: episode.streamUrl
              });
            });
          });
          if (playBtn) {
            const ep1 = s1.episodes[0];
            playBtn.onclick = () => {
              closeDetailModal();
              if (ep1) {
                window.openVideoPlayer({
                  title: `${item.title} E${ep1.episodeNumber}: ${ep1.title}`,
                  epg: "TV Episode",
                  logo: item.poster,
                  streamUrl: ep1.streamUrl
                });
              }
            };
          }
        } else {
          epContainer.innerHTML = `<div style="padding: 16px; color: var(--text-muted); text-align: center;">No episodes found.</div>`;
        }
      };

      if (item.seasons && item.seasons.length > 0) {
        renderEpisodesList();
      } else {
        const sId = item.series_id || (item.id && item.id.replace("ser_", ""));
        epContainer.innerHTML = `<div style="padding: 24px; color: var(--text-muted); text-align: center;"><div class="player-spinner" style="margin: 0 auto 12px auto;"></div>Loading episodes from server...</div>`;
        fetch(`/api/catalog/series-info?series_id=${sId}`)
          .then(res => res.json())
          .then(data => {
            const epsObj = data.episodes || {};
            const sNums = Object.keys(epsObj).sort((a, b) => Number(a) - Number(b));
            if (sNums.length > 0) {
              item.seasons = sNums.map(sNum => ({
                seasonNumber: Number(sNum),
                episodes: (epsObj[sNum] || []).map(ep => ({
                  episodeNumber: ep.episode_num || ep.id,
                  title: ep.title || `Episode ${ep.episode_num}`,
                  duration: ep.info?.duration || "45m",
                  overview: ep.info?.plot || "",
                  streamUrl: `/stream/series/${ep.id}.${ep.container_extension || 'mp4'}`
                }))
              }));
              renderEpisodesList();
            } else {
              epContainer.innerHTML = `<div style="padding: 16px; color: var(--text-muted); text-align: center;">No episodes listed.</div>`;
            }
          })
          .catch(err => {
            console.warn("Error fetching series info:", err);
            epContainer.innerHTML = `<div style="padding: 16px; color: var(--text-muted); text-align: center;">Episodes currently unavailable.</div>`;
          });
      }
    }
  }

  modal.classList.add("active");
};

window.closeDetailModal = function() {
  document.getElementById("detailModal")?.classList.remove("active");
};

window.toggleFavorite = function(id) {
  const s = window.GPTR_APP.state;
  if (s.favorites.includes(id)) {
    s.favorites = s.favorites.filter(f => f !== id);
  } else {
    s.favorites.push(id);
  }
  localStorage.setItem("gptrtv_favs", JSON.stringify(s.favorites));
  renderLiveChannels(s.activeCategory);
};

// ==========================================
// RENDERERS
// ==========================================
function renderHomeView() {
  const s = window.GPTR_APP.state;

  // 1. Home Live Channels Row (First 8 channels)
  const homeCh = document.getElementById("homeChannelPreview");
  if (homeCh && s.channels.length === 0) {
    homeCh.innerHTML = '<p class="empty-state">Connect your provider to load live channels.</p>';
  }
  if (homeCh && s.channels.length > 0) {
    const previewChannels = s.channels.slice(0, 8);
    homeCh.innerHTML = previewChannels.map((ch, index) => {
      const isFav = s.favorites.includes(ch.id);
      const nowTitle = ch.epg?.now?.title || "Live Stream";
      const progress = Math.max(0, Math.min(100, Number(ch.epg?.now?.progress ?? 50) || 0));

      return `
        <div class="channel-card" data-home-channel-index="${index}" tabindex="0" role="button">
          <div class="channel-card-top">
            <div class="channel-logo-wrap">
              <img class="channel-logo" src="${escapeHtml(safeMediaImageUrl(ch.logo))}" alt="${escapeHtml(ch.name)}" onerror="this.onerror=null;this.src='img/logo.png'">
            </div>
            <div class="channel-badges">
              <span class="badge badge-red">LIVE</span>
              <button type="button" class="fav-btn ${isFav ? 'active' : ''}" data-home-favorite-index="${index}" aria-label="Toggle favorite">★</button>
            </div>
          </div>
          <div class="channel-info">
            <h3 class="channel-name">${escapeHtml(ch.name)}</h3>
            <span class="channel-category">${escapeHtml(ch.category)} • ${escapeHtml(ch.quality || 'HD')}</span>
          </div>
          <div class="epg-info">
            <div class="epg-now">▶ ${escapeHtml(nowTitle)}</div>
            <div class="epg-progress-bar"><div class="epg-progress-fill" style="width: ${progress}%;"></div></div>
          </div>
        </div>
      `;
    }).join("");

    homeCh.querySelectorAll("[data-home-channel-index]").forEach(card => {
      const openChannel = () => {
        const channel = previewChannels[Number(card.dataset.homeChannelIndex)];
        if (channel) window.openVideoPlayer({
          title: channel.name,
          epg: channel.epg?.now?.title || "Live Stream",
          logo: safeMediaImageUrl(channel.logo),
          streamUrl: channel.streamUrl,
          channelId: channel.id,
          stream_id: channel.stream_id || ""
        });
      };
      card.addEventListener("click", event => {
        if (!event.target.closest("[data-home-favorite-index]")) openChannel();
      });
      card.addEventListener("keydown", event => {
        if ((event.key === "Enter" || event.key === " ") && !event.target.closest("[data-home-favorite-index]")) {
          event.preventDefault();
          openChannel();
        }
      });
    });
    homeCh.querySelectorAll("[data-home-favorite-index]").forEach(button => {
      button.addEventListener("click", event => {
        event.stopPropagation();
        const channel = previewChannels[Number(button.dataset.homeFavoriteIndex)];
        if (channel) window.toggleFavorite(channel.id);
      });
    });
  }

  // 2. Home Movies Row (First 6 movies)
  const homeMov = document.getElementById("homeMoviePreview");
  if (homeMov && s.movies.length > 0) {
    renderMediaCards(homeMov, s.movies.slice(0, 6), "movie");
  } else if (homeMov) {
    homeMov.innerHTML = '<p class="empty-state">Movies appear here when your provider catalogue is connected.</p>';
  }

  // 3. Home Series Row (All loaded series)
  const homeSer = document.getElementById("homeSeriesPreview");
  if (homeSer && s.series.length > 0) {
    renderMediaCards(homeSer, s.series, "series");
  } else if (homeSer) {
    homeSer.innerHTML = '<p class="empty-state">Series appear here when your provider catalogue is connected.</p>';
  }
}

function updateDOMBadges() {
  const s = window.GPTR_APP.state;
  const countStr = s.channels.length.toLocaleString();
  const badge1 = document.getElementById("liveChannelCountBadge");
  const badge2 = document.getElementById("sidebarChannelCountBadge");
  const codeBadge = document.getElementById("codeStatusBadge");
  const totalDisplay = document.getElementById("liveChannelTotalDisplay");

  if (badge1) badge1.textContent = countStr;
  if (badge2) badge2.textContent = countStr;
  if (totalDisplay) totalDisplay.textContent = `${s.channels.length.toLocaleString()} Channels Available`;

  if (s.activeCode) {
    if (codeBadge) {
      codeBadge.textContent = "VIP Active";
      codeBadge.style.color = "#10B981";
    }
    const btn = document.getElementById("btnHeaderAccessCode");
    if (btn) {
      btn.textContent = "✓ Access Active";
      btn.style.background = "linear-gradient(135deg, #10B981, #059669)";
      btn.style.boxShadow = "0 0 10px rgba(16, 185, 129, 0.4)";
    }
  } else {
    const btn = document.getElementById("btnHeaderAccessCode");
    if (btn) btn.textContent = "Enter Access Code";
  }
}

function renderLiveBanner() {
  const s = window.GPTR_APP.state;
  const container = document.getElementById("liveBannerContainer");
  if (!container) return;

  if (s.activeCode) {
    container.innerHTML = `
      <div class="unlocked-banner">
        <div class="unlocked-banner-text">
          ✓ <strong>Provider access active:</strong> ${s.channels.length.toLocaleString()} live channels loaded for ${escapeHtml(s.session?.name || "your account")}.
        </div>
        <button class="btn-secondary" style="padding: 6px 14px; font-size: 0.8rem;" onclick="window.switchTab('codes')">Manage Code</button>
      </div>
    `;
  } else {
    container.innerHTML = `
      <div class="unlock-prompt-banner">
        <div class="unlock-prompt-text">
          🔑 <strong>Access Code Required:</strong> Connect your subscription to load live TV, movies and series from your provider.
        </div>
        <button class="btn-primary" style="padding: 6px 16px; font-size: 0.82rem; background: linear-gradient(135deg, #F59E0B, #D97706); border:none;" onclick="window.openAccessCodeModal()">
          Enter Access Code
        </button>
      </div>
    `;
  }
}

window.renderCategoryChipsList = function(categories, activeCat, queryFilter = "") {
  const chips = document.getElementById("liveCategoryChips");
  if (!chips) return;
  const s = window.GPTR_APP.state;

  let displayCats = categories;
  if (queryFilter && queryFilter.trim()) {
    const q = queryFilter.toLowerCase().trim();
    displayCats = categories.filter(c => c === "All" || c === "Favorites" || c === activeCat || c.toLowerCase().includes(q));
  }

  chips.innerHTML = displayCats.map(cat => {
    const count = cat === "All" ? s.channels.length : (cat === "Favorites" ? s.favorites.length : s.channels.filter(c => c.category === cat).length);
    return `
      <button class="chip ${cat === activeCat ? 'active' : ''}" onclick="window.selectCategoryDropdown('${escapeQuotes(cat)}')">
        ${cat} <span class="chip-count">${count.toLocaleString()}</span>
      </button>
    `;
  }).join("");
};

window.filterCategoryChips = function(query) {
  const s = window.GPTR_APP.state;
  const uniqueCats = [...new Set(s.channels.map(c => c.category))].filter(Boolean);
  const categories = ["All", "Favorites", ...uniqueCats];
  window.renderCategoryChipsList(categories, s.activeCategory || "All", query);
};

function renderLiveChannels(filterCategory = "All", searchQuery = "") {
  const s = window.GPTR_APP.state;
  s.activeCategory = filterCategory;

  renderLiveBanner();
  updateDOMBadges();

  const uniqueCats = [...new Set(s.channels.map(c => c.category))].filter(Boolean);
  const categories = ["All", "Favorites", ...uniqueCats];

  const dropdown = document.getElementById("liveCategoryDropdown");
  if (dropdown) {
    dropdown.innerHTML = categories.map(cat => {
      const count = cat === "All" ? s.channels.length : (cat === "Favorites" ? s.favorites.length : s.channels.filter(c => c.category === cat).length);
      return `<option value="${escapeQuotes(cat)}" ${cat === filterCategory ? 'selected' : ''}>${cat} (${count.toLocaleString()})</option>`;
    }).join("");
  }

  // Render ALL 157 Categories as chips! (Restored full category catalogue)
  const filterInput = document.getElementById("categoryFilterInput");
  window.renderCategoryChipsList(categories, filterCategory, filterInput ? filterInput.value : "");

  const trimmedQuery = (searchQuery || "").trim();
  let filtered = s.channels;
  if (trimmedQuery) {
    const q = trimmedQuery.toLowerCase();
    filtered = filtered.filter(c =>
      String(c.name || "").toLowerCase().includes(q) ||
      String(c.category || "").toLowerCase().includes(q) ||
      String(c.num || "").toLowerCase().includes(q)
    );
    if (filterCategory === "Favorites") {
      filtered.sort((a, b) => Number(s.favorites.includes(b.id)) - Number(s.favorites.includes(a.id)));
    } else if (filterCategory !== "All") {
      filtered.sort((a, b) => Number(b.category === filterCategory) - Number(a.category === filterCategory));
    }
  } else if (filterCategory === "Favorites") {
    filtered = filtered.filter(c => s.favorites.includes(c.id));
  } else if (filterCategory !== "All") {
    filtered = filtered.filter(c => c.category === filterCategory);
  }

  const grid = document.getElementById("channelGrid");
  if (!grid) return;

  if (filtered.length === 0) {
    const message = searchQuery.trim()
      ? `No channels match "${escapeHtml(searchQuery.trim())}" in this category.`
      : "No channels are currently assigned to this category.";
    grid.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 50px 20px; color: var(--text-muted);"><h3>${message}</h3><p>Clear the search or choose another category to see more channels.</p></div>`;
    return;
  }

  const pageLimit = (s.liveCurrentPage || 1) * (s.livePageSize || 60);
  const paged = filtered.slice(0, pageLimit);

  grid.innerHTML = paged.map((ch, index) => {
    const isFav = s.favorites.includes(ch.id);
    const nowTitle = ch.epg?.now?.title || "Live Stream";
    const progress = Math.max(0, Math.min(100, Number(ch.epg?.now?.progress ?? 50) || 0));

    return `
      <div class="channel-card" data-channel-index="${index}" tabindex="0" role="button">
        <div class="channel-card-top">
          <div class="channel-logo-wrap">
            <img class="channel-logo" src="${escapeHtml(ch.logo || 'img/logo.png')}" alt="${escapeHtml(ch.name)}" loading="lazy" onerror="this.onerror=null;this.src='img/logo.png'">
          </div>
          <div class="channel-badges">
            <span class="badge badge-red">LIVE</span>
            <button class="fav-btn ${isFav ? 'active' : ''}" data-favorite-index="${index}" aria-label="Toggle favorite">★</button>
          </div>
        </div>
        <div class="channel-info">
          <h3 class="channel-name" title="${escapeHtml(ch.name)}">${escapeHtml(ch.name)}</h3>
          <span class="channel-category">${escapeHtml(ch.category)} • ${escapeHtml(ch.quality || 'HD')}</span>
        </div>
        <div class="epg-info">
          <div class="epg-now">▶ ${escapeHtml(nowTitle)}</div>
          <div class="epg-progress-bar"><div class="epg-progress-fill" style="width: ${progress}%;"></div></div>
        </div>
      </div>
    `;
  }).join("");

  grid.querySelectorAll("[data-channel-index]").forEach(card => {
    const openChannel = () => {
      const channel = paged[Number(card.dataset.channelIndex)];
      if (channel) window.openVideoPlayer({
        title: channel.name, epg: channel.epg?.now?.title || "Live Stream",
        logo: channel.logo, streamUrl: channel.streamUrl, directUrl: channel.directUrl || "",
        channelId: channel.id, stream_id: channel.stream_id || ""
      });
    };
    card.addEventListener("click", event => {
      if (!event.target.closest("[data-favorite-index]")) openChannel();
    });
    card.addEventListener("keydown", event => {
      if ((event.key === "Enter" || event.key === " ") && !event.target.closest("[data-favorite-index]")) {
        event.preventDefault();
        openChannel();
      }
    });
  });
  grid.querySelectorAll("[data-favorite-index]").forEach(button => {
    button.addEventListener("click", event => {
      event.stopPropagation();
      const channel = paged[Number(button.dataset.favoriteIndex)];
      if (channel) window.toggleFavorite(channel.id);
    });
  });

  if (filtered.length > paged.length) {
    const paginationHtml = `
      <div class="pagination-wrap">
        <div class="channel-count-info">Showing ${paged.length.toLocaleString()} of ${filtered.length.toLocaleString()} channels</div>
        <button class="btn-primary" style="padding: 10px 24px; font-weight: 700; border-radius: var(--radius-full);" onclick="window.loadMoreChannels()">
          Load More Channels (+60)
        </button>
      </div>
    `;
    grid.insertAdjacentHTML("beforeend", paginationHtml);
  }
}

window.loadMoreChannels = function() {
  const s = window.GPTR_APP.state;
  s.liveCurrentPage = (s.liveCurrentPage || 1) + 1;
  renderLiveChannels(s.activeCategory, document.getElementById("globalSearch")?.value || "");
};

window.selectCategoryDropdown = function(cat) {
  const s = window.GPTR_APP.state;
  s.liveCurrentPage = 1;

  // A previous global search can remain active while the user changes tabs.
  // Clear it so selecting a category shows that category's full channel list.
  const globalSearch = document.getElementById("globalSearch");
  if (globalSearch) globalSearch.value = "";
  const clearBtn = document.getElementById("clearGlobalSearch");
  if (clearBtn) clearBtn.style.display = "none";

  renderLiveChannels(cat, "");
};

window.renderMovieCategoryChipsList = function(categories, activeCat, queryFilter = "") {
  const chips = document.getElementById("movieCategoryChips");
  if (!chips) return;
  const s = window.GPTR_APP.state;

  let displayCats = categories;
  if (queryFilter && queryFilter.trim()) {
    const q = queryFilter.toLowerCase().trim();
    displayCats = categories.filter(c => c === "All" || c === activeCat || c.toLowerCase().includes(q));
  }

  chips.innerHTML = displayCats.map(cat => {
    const count = cat === "All" ? s.movies.length : s.movies.filter(m => m.genre === cat).length;
    return `
      <button class="chip ${cat === activeCat ? 'active' : ''}" onclick="window.selectMovieCategory('${escapeQuotes(cat)}')">
        ${cat} <span class="chip-count">${count > 0 ? count : ''}</span>
      </button>
    `;
  }).join("");
};

window.filterMovieCategoryChips = function(query) {
  const s = window.GPTR_APP.state;
  const rawCats = (s.vodCategories && s.vodCategories.length > 0)
    ? s.vodCategories.map(c => c.category_name)
    : [...new Set(s.movies.map(m => m.genre).filter(Boolean))];
  const genres = ["All", ...rawCats];
  window.renderMovieCategoryChipsList(genres, s.activeMovieGenre || "All", query);
};

function renderMovies(filterGenre = "All") {
  const s = window.GPTR_APP.state;
  s.activeMovieGenre = filterGenre;

  const rawCats = (s.vodCategories && s.vodCategories.length > 0)
    ? s.vodCategories.map(c => c.category_name)
    : [...new Set(s.movies.map(m => m.genre).filter(Boolean))];
  const genres = ["All", ...rawCats];

  const dropdown = document.getElementById("movieCategoryDropdown");
  if (dropdown) {
    dropdown.innerHTML = genres.map(g => {
      const count = g === "All" ? s.movies.length : s.movies.filter(m => m.genre === g).length;
      return `<option value="${escapeQuotes(g)}" ${g === filterGenre ? 'selected' : ''}>${g} ${count > 0 ? '(' + count + ')' : ''}</option>`;
    }).join("");
  }

  const filterInput = document.getElementById("movieCategoryFilterInput");
  window.renderMovieCategoryChipsList(genres, filterGenre, filterInput ? filterInput.value : "");

  const totalDisplay = document.getElementById("movieTotalDisplay");
  if (totalDisplay) {
    const totalCount = s.vodCategories ? s.vodCategories.length : 0;
    totalDisplay.textContent = `${totalCount} Movie Categories • ${s.movies.length} Movies Loaded`;
  }

  let filtered = s.movies;
  if (filterGenre !== "All") {
    filtered = filtered.filter(m => m.genre === filterGenre || m.categoryId === filterGenre);
  }

  const grid = document.getElementById("movieGrid");
  if (!grid) return;

  if (filtered.length === 0) {
    grid.innerHTML = `
      <div class="empty-state">
        ${s.vodCategories?.length ? "No movies are loaded in this category yet. Select a category to fetch its catalogue." : "Movie categories are unavailable. Check your provider connection and try again."}
      </div>
    `;
    return;
  }

  renderMediaCards(grid, filtered, "movie");
}

window.selectMovieCategory = async function(cat) {
  const s = window.GPTR_APP.state;
  s.activeMovieGenre = cat;
  if (cat === "All") {
    renderMovies("All");
    return;
  }

  const category = (s.vodCategories || []).find(item => item.category_name === cat);
  if (!category || category.category_id == null) {
    renderMovies(cat);
    return;
  }

  if (!(s.loadedMovieCategories instanceof Set)) s.loadedMovieCategories = new Set();
  const categoryId = String(category.category_id);
  if (!s.loadedMovieCategories.has(categoryId)) {
    const grid = document.getElementById("movieGrid");
    if (grid) grid.innerHTML = '<p class="empty-state">Loading movies from your provider…</p>';
    try {
      const response = await fetch(`/api/catalog/vod-streams?category_id=${encodeURIComponent(categoryId)}`, { credentials: "same-origin" });
      if (!response.ok) throw new Error(`Movie request failed (${response.status}).`);
      const items = await response.json();
      if (!Array.isArray(items)) throw new Error("Invalid movie catalogue response.");
      const formatted = items.filter(item => item && item.stream_id != null).map(item => {
        const extension = /^[a-z0-9]{2,5}$/i.test(String(item.container_extension || "")) ? item.container_extension : "mp4";
        const poster = safeMediaImageUrl(item.stream_icon);
        return {
          id: "vod_" + item.stream_id,
          stream_id: item.stream_id,
          title: item.name || "Untitled movie",
          genre: category.category_name,
          categoryId,
          year: (String(item.name || "").match(/\((\d{4})\)/) || [])[1] || "",
          rating: item.rating || "N/A",
          poster,
          backdrop: poster,
          streamUrl: `/stream/movie/${encodeURIComponent(item.stream_id)}.${extension}`,
          synopsis: item.plot || item.description || "",
          description: item.plot || item.description || "",
          quality: /4K/i.test(item.name || "") ? "4K" : (/FHD/i.test(item.name || "") ? "FHD" : ""),
          duration: item.duration || (Number(item.duration_secs) > 0 ? formatTime(Number(item.duration_secs)) : "")
        };
      });
      const existingIds = new Set(s.movies.map(item => item.id));
      formatted.forEach(item => {
        if (!existingIds.has(item.id)) {
          s.movies.push(item);
          existingIds.add(item.id);
        }
      });
      s.loadedMovieCategories.add(categoryId);
    } catch (error) {
      console.warn("[CATALOG] Movie category unavailable:", error);
      if (grid) grid.innerHTML = '<p class="empty-state">Movies could not be loaded from the provider. Please try again later.</p>';
      return;
    }
  }

  renderMovies(cat);
};

window.renderSeriesCategoryChipsList = function(categories, activeCat, queryFilter = "") {
  const chips = document.getElementById("seriesCategoryChips");
  if (!chips) return;
  const s = window.GPTR_APP.state;

  let displayCats = categories;
  if (queryFilter && queryFilter.trim()) {
    const q = queryFilter.toLowerCase().trim();
    displayCats = categories.filter(category =>
      category === "All" || category === activeCat || String(category).toLowerCase().includes(q)
    );
  }

  chips.innerHTML = displayCats.map(category => {
    const count = category === "All"
      ? s.series.length
      : s.series.filter(item => item.genre === category).length;
    return `
      <button class="chip ${category === activeCat ? 'active' : ''}" onclick="window.selectSeriesCategory('${escapeQuotes(category)}')">
        ${escapeHtml(category)} <span class="chip-count">${count > 0 ? count : ''}</span>
      </button>
    `;
  }).join("");
};

window.filterSeriesCategoryChips = function(query) {
  const s = window.GPTR_APP.state;
  const rawCats = (s.seriesCategories && s.seriesCategories.length > 0)
    ? s.seriesCategories.map(c => c.category_name)
    : [...new Set(s.series.map(ser => ser.genre).filter(Boolean))];
  const genres = ["All", ...rawCats];
  window.renderSeriesCategoryChipsList(genres, s.activeSeriesGenre || "All", query);
};

function renderSeries(filterGenre = "All") {
  const s = window.GPTR_APP.state;
  s.activeSeriesGenre = filterGenre;

  const rawCats = (s.seriesCategories && s.seriesCategories.length > 0)
    ? s.seriesCategories.map(c => c.category_name)
    : [...new Set(s.series.map(ser => ser.genre).filter(Boolean))];
  const genres = ["All", ...rawCats];

  const dropdown = document.getElementById("seriesCategoryDropdown");
  if (dropdown) {
    dropdown.innerHTML = genres.map(g => {
      const count = g === "All" ? s.series.length : s.series.filter(ser => ser.genre === g).length;
      return `<option value="${escapeQuotes(g)}" ${g === filterGenre ? 'selected' : ''}>${g} ${count > 0 ? '(' + count + ')' : ''}</option>`;
    }).join("");
  }

  const filterInput = document.getElementById("seriesCategoryFilterInput");
  window.renderSeriesCategoryChipsList(genres, filterGenre, filterInput ? filterInput.value : "");

  const totalDisplay = document.getElementById("seriesTotalDisplay");
  if (totalDisplay) {
    const totalCount = s.seriesCategories ? s.seriesCategories.length : 0;
    totalDisplay.textContent = `${totalCount} TV Series Categories • ${s.series.length} Shows Loaded`;
  }

  let filtered = s.series;
  if (filterGenre !== "All") {
    filtered = filtered.filter(ser => ser.genre === filterGenre || ser.categoryId === filterGenre);
  }

  const grid = document.getElementById("seriesGrid");
  if (!grid) return;

  if (filtered.length === 0) {
    grid.innerHTML = `
      <div class="empty-state">
        ${s.seriesCategories?.length ? "No series are loaded in this category yet. Select a category to fetch its catalogue." : "Series categories are unavailable. Check your provider connection and try again."}
      </div>
    `;
    return;
  }

  renderMediaCards(grid, filtered, "series");
}

window.selectSeriesCategory = async function(cat) {
  const s = window.GPTR_APP.state;
  s.activeSeriesGenre = cat;
  if (cat === "All") {
    renderSeries("All");
    return;
  }

  const category = (s.seriesCategories || []).find(item => item.category_name === cat);
  if (!category || category.category_id == null) {
    renderSeries(cat);
    return;
  }

  if (!(s.loadedSeriesCategories instanceof Set)) s.loadedSeriesCategories = new Set();
  const categoryId = String(category.category_id);
  if (!s.loadedSeriesCategories.has(categoryId)) {
    const grid = document.getElementById("seriesGrid");
    if (grid) grid.innerHTML = '<p class="empty-state">Loading series from your provider…</p>';
    try {
      const response = await fetch(`/api/catalog/series?category_id=${encodeURIComponent(categoryId)}`, { credentials: "same-origin" });
      if (!response.ok) throw new Error(`Series request failed (${response.status}).`);
      const items = await response.json();
      if (!Array.isArray(items)) throw new Error("Invalid series catalogue response.");
      const formatted = items.filter(item => item && item.series_id != null).map(item => {
        const poster = safeMediaImageUrl(item.cover);
        return {
          id: "ser_" + item.series_id,
          series_id: item.series_id,
          title: item.name || "Untitled series",
          genre: category.category_name,
          categoryId,
          seasonsCount: item.seasons_count || item.seasonsCount || null,
          rating: item.rating || "N/A",
          poster,
          backdrop: poster,
          synopsis: item.plot || item.description || "",
          description: item.plot || item.description || ""
        };
      });
      const existingIds = new Set(s.series.map(item => item.id));
      formatted.forEach(item => {
        if (!existingIds.has(item.id)) {
          s.series.push(item);
          existingIds.add(item.id);
        }
      });
      s.loadedSeriesCategories.add(categoryId);
    } catch (error) {
      console.warn("[CATALOG] Series category unavailable:", error);
      if (grid) grid.innerHTML = '<p class="empty-state">Series could not be loaded from the provider. Please try again later.</p>';
      return;
    }
  }

  renderSeries(cat);
};

function renderCricketSection(searchQuery = "") {
  const container = document.getElementById("cricketCardContainer");
  if (!container) return;
  const channels = window.GPTR_APP.state.channels || [];
  let sportsChannels = channels.filter(channel =>
    /sport|cricket|football|soccer|tennis|motorsport|racing|golf|basketball|rugby|hockey|fight|wrestling/i
      .test(`${channel.category || ""} ${channel.name || ""}`)
  );

  const q = (searchQuery || "").trim().toLowerCase();
  if (q) {
    sportsChannels = sportsChannels.filter(channel =>
      String(channel.name || "").toLowerCase().includes(q) ||
      String(channel.category || "").toLowerCase().includes(q)
    );
  }

  if (sportsChannels.length === 0) {
    container.innerHTML = q
      ? `<p class="empty-state">No sports channels match "${escapeHtml(searchQuery.trim())}".</p>`
      : '<p class="empty-state">No sports channels were found in your connected provider catalogue.</p>';
    return;
  }

  container.innerHTML = `
    <div class="media-grid">
      ${sportsChannels.map((channel, index) => `
        <button type="button" class="channel-card" data-sports-channel-index="${index}" style="text-align:left;border:0;color:inherit;">
          <div class="channel-card-top">
            <div class="channel-logo-wrap"><img class="channel-logo" src="${escapeHtml(safeMediaImageUrl(channel.logo))}" alt="${escapeHtml(channel.name)}" loading="lazy"></div>
            <span class="badge badge-red">LIVE CHANNEL</span>
          </div>
          <div class="channel-info">
            <h3 class="channel-name">${escapeHtml(channel.name)}</h3>
            <span class="channel-category">${escapeHtml(channel.category || "Sports")}</span>
          </div>
        </button>
      `).join("")}
    </div>
  `;

  container.querySelectorAll("[data-sports-channel-index]").forEach(card => {
    card.addEventListener("click", () => {
      const channel = sportsChannels[Number(card.dataset.sportsChannelIndex)];
      if (!channel) return;
      window.openVideoPlayer({
        title: channel.name,
        epg: channel.category || "Sports",
        logo: safeMediaImageUrl(channel.logo),
        streamUrl: channel.streamUrl,
        channelId: channel.id,
        stream_id: channel.stream_id || ""
      });
    });
  });
}

function renderBiggBoss() {
  const grid = document.getElementById("multicamGrid");
  if (!grid) return;
  const channels = window.GPTR_APP.state.channels || [];
  const feeds = channels.filter(channel =>
    /bigg[\s_-]*boss/i.test(`${channel.category || ""} ${channel.name || ""}`)
  );

  if (feeds.length === 0) {
    grid.innerHTML = '<p class="empty-state">No Bigg Boss live channels are present in your connected provider catalogue.</p>';
    return;
  }

  grid.innerHTML = feeds.map((channel, index) => `
    <button type="button" class="multicam-feed" data-bigg-boss-feed-index="${index}" style="text-align:left;border:0;color:inherit;">
      <div class="multicam-thumb-wrap">
        <img src="${escapeHtml(safeMediaImageUrl(channel.logo))}" alt="${escapeHtml(channel.name)}" loading="lazy">
        <div class="cam-badge">LIVE CHANNEL</div>
        <div class="play-circle" style="position: absolute;">
          <svg viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg>
        </div>
      </div>
      <div class="multicam-feed-info">
        <div><strong>${escapeHtml(channel.name)}</strong><div style="font-size:0.8rem;color:var(--text-muted);">${escapeHtml(channel.category || "Bigg Boss")}</div></div>
        <span class="badge badge-red">LIVE</span>
      </div>
    </button>
  `).join("");

  grid.querySelectorAll("[data-bigg-boss-feed-index]").forEach(card => {
    card.addEventListener("click", () => {
      const channel = feeds[Number(card.dataset.biggBossFeedIndex)];
      if (!channel) return;
      window.openVideoPlayer({
        title: channel.name,
        epg: channel.category || "Bigg Boss",
        logo: safeMediaImageUrl(channel.logo),
        streamUrl: channel.streamUrl,
        channelId: channel.id,
        stream_id: channel.stream_id || ""
      });
    });
  });
}


function renderMusicSection(searchQuery = "") {
  const list = document.getElementById("songList");
  if (!list) return;
  const channels = window.GPTR_APP.state.channels || [];
  let musicChannels = channels.filter(channel =>
    /music|mtv|vh1|club|radio|beats/i.test(`${channel.category || ""} ${channel.name || ""}`)
  );
  const q = (searchQuery || "").trim().toLowerCase();
  if (q) {
    musicChannels = musicChannels.filter(channel =>
      String(channel.name || "").toLowerCase().includes(q) ||
      String(channel.category || "").toLowerCase().includes(q)
    );
  }

  const lyrics = document.getElementById("lyricsScroll");
  if (lyrics) {
    lyrics.textContent = "Synced lyrics require a separate licensed on-demand music provider.";
  }

  const state = window.GPTR_APP.state;
  state.currentTrack = null;
  state.isPlayingMusic = false;
  state.audioElement.pause();
  state.audioElement.removeAttribute("src");
  state.audioElement.load();
  ["musicPlayBtn", "musicPrevBtn", "musicNextBtn", "musicProgress"].forEach(id => {
    const control = document.getElementById(id);
    if (control) control.disabled = true;
  });
  const title = document.getElementById("musicTitle");
  const artist = document.getElementById("musicArtist");
  const thumb = document.getElementById("musicThumb");
  const current = document.getElementById("musicTimeCurrent");
  const total = document.getElementById("musicTimeTotal");
  if (title) title.textContent = "Live music channels";
  if (artist) artist.textContent = "From your connected TV provider";
  if (thumb) thumb.src = "img/logo.png";
  if (current) current.textContent = "0:00";
  if (total) total.textContent = "0:00";

  if (musicChannels.length === 0) {
    list.innerHTML = '<p class="empty-state">No music channels were found in your connected provider catalogue.</p>';
    return;
  }

  list.innerHTML = musicChannels.map((channel, index) => `
    <button type="button" class="song-item" data-music-channel-index="${index}" style="width:100%;text-align:left;border:0;color:inherit;">
      <div class="song-left">
        <img class="song-cover" src="${escapeHtml(safeMediaImageUrl(channel.logo))}" alt="${escapeHtml(channel.name)}" loading="lazy">
        <div><div class="song-title">${escapeHtml(channel.name)}</div><div class="song-artist">${escapeHtml(channel.category || "Music")}</div></div>
      </div>
      <span class="badge badge-red">LIVE</span>
    </button>
  `).join("");

  list.querySelectorAll("[data-music-channel-index]").forEach(button => {
    button.addEventListener("click", () => {
      const channel = musicChannels[Number(button.dataset.musicChannelIndex)];
      if (!channel) return;
      window.openVideoPlayer({
        title: channel.name,
        epg: channel.category || "Music",
        logo: safeMediaImageUrl(channel.logo),
        streamUrl: channel.streamUrl,
        channelId: channel.id,
        stream_id: channel.stream_id || ""
      });
    });
  });
}


function playTrack(track) {
  const s = window.GPTR_APP.state;
  s.currentTrack = track;

  const title = document.getElementById("musicTitle");
  const artist = document.getElementById("musicArtist");
  const thumb = document.getElementById("musicThumb");
  const btn = document.getElementById("musicPlayBtn");

  if (title) title.textContent = track.title;
  if (artist) artist.textContent = track.artist;
  if (thumb) thumb.src = track.cover;

  s.audioElement.src = track.audioUrl;
  s.audioElement.play().then(() => {
    s.isPlayingMusic = true;
    if (btn) btn.textContent = "⏸";
  }).catch(e => console.log(e));

  renderMusicSection();
}

function renderLyrics() {
  const s = window.GPTR_APP.state;
  const scroll = document.getElementById("lyricsScroll");
  if (!scroll || !Array.isArray(s.currentTrack?.lyrics)) return;

  scroll.innerHTML = s.currentTrack.lyrics.map((line, index) => `
    <div class="lyrics-line ${index === s.currentLyricIndex ? 'active' : ''}" data-lyric-index="${index}" role="button" tabindex="0">
      ${escapeHtml(line.text)}
    </div>
  `).join("");

  scroll.querySelectorAll("[data-lyric-index]").forEach(item => {
    const seekToLyric = () => {
      const line = s.currentTrack?.lyrics?.[Number(item.dataset.lyricIndex)];
      const time = Number(line?.time);
      if (!Number.isFinite(time) || time < 0 || !s.audioElement) return;
      s.audioElement.currentTime = time;
    };
    item.addEventListener("click", seekToLyric);
    item.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        seekToLyric();
      }
    });
  });
}

function renderDrawerChannelItems(channels) {
  const s = window.GPTR_APP.state;
  const drawer = document.getElementById("drawerList");
  if (!drawer) return;

  const list = (channels || []).slice(0, 150);
  if (list.length === 0) {
    drawer.innerHTML = '<div style="text-align:center; padding: 28px 12px; color: var(--text-muted); font-size: 0.88rem;">No matching channels found.</div>';
    return;
  }

  drawer.innerHTML = list.map((ch, idx) => {
    const isActive = s.currentVideoItem?.channelId ? ch.id === s.currentVideoItem.channelId : idx === s.currentChannelIndex;
    return `
      <div class="drawer-item ${isActive ? 'active' : ''}" data-drawer-idx="${idx}" tabindex="0" role="button">
        <img class="drawer-thumb" src="${escapeHtml(safeMediaImageUrl(ch.logo))}" alt="${escapeHtml(ch.name)}" onerror="this.onerror=null;this.src='img/logo.png'">
        <div style="overflow: hidden;">
          <div style="font-weight: 700; font-size: 0.9rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(ch.name)}</div>
          <div style="font-size: 0.75rem; color: var(--text-muted);">${escapeHtml(ch.category || "Live TV")}</div>
        </div>
      </div>
    `;
  }).join("");

  drawer.querySelectorAll("[data-drawer-idx]").forEach(item => {
    const openChannel = () => {
      const ch = list[Number(item.dataset.drawerIdx)];
      if (!ch) return;
      const fullIndex = s.channels.findIndex(c => c.id === ch.id);
      if (fullIndex >= 0) s.currentChannelIndex = fullIndex;
      window.openVideoPlayer({
        title: ch.name,
        epg: ch.category || "Live Broadcast",
        logo: safeMediaImageUrl(ch.logo),
        streamUrl: ch.streamUrl,
        directUrl: ch.directUrl || "",
        channelId: ch.id,
        stream_id: ch.stream_id || ""
      });
    };
    item.addEventListener("click", openChannel);
    item.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openChannel();
      }
    });
  });
}

function renderChannelDrawer() {
  const s = window.GPTR_APP.state;
  const searchInput = document.getElementById("drawerSearchInput");
  if (searchInput) searchInput.value = "";
  renderDrawerChannelItems(s.channels);
}

window.filterDrawerChannels = function(query) {
  const s = window.GPTR_APP.state;
  const q = (query || "").trim().toLowerCase();
  const filtered = q
    ? s.channels.filter(ch =>
        String(ch.name || "").toLowerCase().includes(q) ||
        String(ch.category || "").toLowerCase().includes(q) ||
        String(ch.num || "").toLowerCase().includes(q)
      )
    : s.channels;
  renderDrawerChannelItems(filtered);
};

let osdTimeout = null;
function showOSD() {
  const osd = document.querySelector(".video-osd");
  if (!osd) return;
  osd.classList.remove("hidden");
  clearTimeout(osdTimeout);
  osdTimeout = setTimeout(() => {
    const video = document.getElementById("mainVideoPlayer");
    const drawer = document.getElementById("channelDrawer");
    const settings = document.getElementById("playerSettingsModal");
    if (video && !video.paused && drawer && !drawer.classList.contains("open") && settings && !settings.classList.contains("active")) {
      osd.classList.add("hidden");
    }
  }, 3500);
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

window.togglePlayPause = function() {
  const video = document.getElementById("mainVideoPlayer");
  if (!video) return;
  if (video.paused) {
    video.play().catch(e => console.warn("play err:", e));
  } else {
    video.pause();
  }
  showOSD();
};

window.seekPlayer = function(seconds) {
  const video = document.getElementById("mainVideoPlayer");
  if (!video) return;
  const dur = video.duration;
  if (Number.isFinite(dur) && dur > 0) {
    video.currentTime = Math.max(0, Math.min(dur, video.currentTime + seconds));
  }
  showOSD();
};

window.openPlayerSettings = function() {
  const modal = document.getElementById("playerSettingsModal");
  if (modal) modal.classList.add("active");
  window.updatePlayerDiagnostics();
};

window.closePlayerSettings = function() {
  const modal = document.getElementById("playerSettingsModal");
  if (modal) modal.classList.remove("active");
};

window.setPlayerEngine = function(engine) {
  const s = window.GPTR_APP.state;
  document.getElementById("segEngineMpegts")?.classList.toggle("active", engine === "mpegts");
  document.getElementById("segEngineHls")?.classList.toggle("active", engine === "hls");
  const engineBtn = document.getElementById("osdEngineBtn");
  if (engineBtn) engineBtn.textContent = engine === "mpegts" ? "⚡ TS" : "📡 HLS";
  if (s.currentVideoItem) {
    window.openVideoPlayer(s.currentVideoItem, engine);
  }
  window.updatePlayerDiagnostics();
};

window.setPlayerAspectRatio = function(mode) {
  const video = document.getElementById("mainVideoPlayer");
  const aspectBtn = document.getElementById("osdAspectBtn");
  if (!video) return;

  document.querySelectorAll(".aspect-chips .chip").forEach(c => c.classList.remove("active"));

  if (mode === "contain") {
    video.style.objectFit = "contain";
    video.style.aspectRatio = "unset";
    document.getElementById("aspectFit")?.classList.add("active");
    if (aspectBtn) aspectBtn.textContent = "FIT";
  } else if (mode === "cover") {
    video.style.objectFit = "cover";
    video.style.aspectRatio = "unset";
    document.getElementById("aspectFill")?.classList.add("active");
    if (aspectBtn) aspectBtn.textContent = "FILL";
  } else if (mode === "fill") {
    video.style.objectFit = "fill";
    video.style.aspectRatio = "unset";
    document.getElementById("aspectStretch")?.classList.add("active");
    if (aspectBtn) aspectBtn.textContent = "STRETCH";
  } else if (mode === "16:9") {
    video.style.objectFit = "contain";
    video.style.aspectRatio = "16 / 9";
    document.getElementById("aspect169")?.classList.add("active");
    if (aspectBtn) aspectBtn.textContent = "16:9";
  } else if (mode === "4:3") {
    video.style.objectFit = "contain";
    video.style.aspectRatio = "4 / 3";
    document.getElementById("aspect43")?.classList.add("active");
    if (aspectBtn) aspectBtn.textContent = "4:3";
  }
};

window.setPlayerVolume = function(val) {
  const video = document.getElementById("mainVideoPlayer");
  if (!video) return;
  const num = parseFloat(val);
  video.volume = num;
  video.muted = (num === 0);
  const label = document.getElementById("settingsVolumeLabel");
  if (label) label.textContent = `${Math.round(num * 100)}%`;
  const osdSlider = document.getElementById("osdVolumeSlider");
  if (osdSlider) osdSlider.value = num;
  const setSlider = document.getElementById("settingsVolumeSlider");
  if (setSlider) setSlider.value = num;
  window.updateVolumeIcon();
};

window.toggleMute = function() {
  const video = document.getElementById("mainVideoPlayer");
  if (!video) return;
  video.muted = !video.muted;
  window.updateVolumeIcon();
  showOSD();
};

window.updateVolumeIcon = function() {
  const video = document.getElementById("mainVideoPlayer");
  const icon = document.getElementById("osdVolumeIcon");
  const muteBtn = document.getElementById("settingsMuteBtn");
  if (!video) return;
  if (video.muted || video.volume === 0) {
    if (icon) icon.innerHTML = '<path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/>';
    if (muteBtn) muteBtn.textContent = "🔇";
  } else {
    if (icon) icon.innerHTML = '<path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"/>';
    if (muteBtn) muteBtn.textContent = "🔊";
  }
};

let wakeLockSentinel = null;
window.toggleWakeLock = async function(enable) {
  if (typeof navigator === "undefined" || !('wakeLock' in navigator)) {
    console.log("WakeLock API not supported by browser.");
    return;
  }
  if (enable) {
    try {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      console.log("Screen WakeLock acquired successfully.");
      wakeLockSentinel.addEventListener('release', () => {
        console.log("Screen WakeLock released.");
      });
    } catch (err) {
      console.warn("WakeLock request error:", err);
    }
  } else {
    if (wakeLockSentinel) {
      try {
        await wakeLockSentinel.release();
      } catch (e) {}
      wakeLockSentinel = null;
    }
  }
};

window.updatePlayerDiagnostics = function() {
  const s = window.GPTR_APP.state;
  const video = document.getElementById("mainVideoPlayer");
  const diagEngine = document.getElementById("diagEngine");
  const diagStatus = document.getElementById("diagStatus");
  const diagBuffer = document.getElementById("diagBuffer");
  const diagResolution = document.getElementById("diagResolution");

  if (diagEngine) diagEngine.textContent = (s.currentEngine || "mpegts").toUpperCase();
  if (video) {
    if (diagStatus) {
      diagStatus.textContent = video.paused ? "Paused" : (video.readyState >= 3 ? "Playing" : "Buffering");
      diagStatus.style.color = video.paused ? "#F59E0B" : (video.readyState >= 3 ? "#10B981" : "#38BDF8");
    }
    if (diagResolution) {
      diagResolution.textContent = (video.videoWidth && video.videoHeight) ? `${video.videoWidth} x ${video.videoHeight}` : "Detecting...";
    }
    if (diagBuffer) {
      let bufSec = 0;
      if (video.buffered && video.buffered.length > 0) {
        for (let i = 0; i < video.buffered.length; i++) {
          if (video.buffered.start(i) <= video.currentTime && video.currentTime <= video.buffered.end(i)) {
            bufSec = (video.buffered.end(i) - video.currentTime).toFixed(1);
            break;
          }
        }
      }
      diagBuffer.textContent = `${bufSec}s`;
    }
  }
};

// ==========================================
// INITIALIZATION
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
  const s = window.GPTR_APP.state;

  // Apply Theme
  if (s.theme !== "default") {
    document.documentElement.setAttribute("data-theme", s.theme);
  }

  // Clock
  function tickClock() {
    const clock = document.getElementById("clockDisplay");
    if (clock) clock.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  }
  tickClock();
  setInterval(tickClock, 1000);

  // Setup Sidebar, Top Tabs, and Mobile Bottom Nav Click handlers
  document.querySelectorAll(".nav-item, .top-tab-item, .bottom-nav-item").forEach(item => {
    item.addEventListener("click", () => {
      const tab = item.getAttribute("data-tab");
      if (tab) window.switchTab(tab);
    });
  });

  // Mobile Menu & Backdrop toggle
  const mobileSidebar = document.querySelector(".sidebar");
  const mobileMenuToggle = document.getElementById("menuToggle");
  const mobileBackdrop = document.getElementById("sidebarBackdrop");
  window.setMobileSidebarOpen = function(isOpen) {
    if (!mobileSidebar) return;
    const open = Boolean(isOpen);
    mobileSidebar.classList.toggle("open", open);
    if (mobileBackdrop) mobileBackdrop.classList.toggle("active", open);
    if (mobileMenuToggle) mobileMenuToggle.setAttribute("aria-expanded", String(open));
  };
  mobileMenuToggle?.addEventListener("click", (event) => {
    event.stopPropagation();
    window.setMobileSidebarOpen(!mobileSidebar?.classList.contains("open"));
  });
  document.addEventListener("click", (event) => {
    if (!mobileSidebar?.classList.contains("open")) return;
    if (mobileSidebar.contains(event.target) || mobileMenuToggle?.contains(event.target)) return;
    window.setMobileSidebarOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !mobileSidebar?.classList.contains("open")) return;
    window.setMobileSidebarOpen(false);
    mobileMenuToggle?.focus();
  });

  // Hero Dots
  document.querySelectorAll(".hero-dots .dot").forEach((dot, idx) => {
    dot.addEventListener("click", () => {
      document.querySelectorAll(".hero-slide").forEach((sl, i) => sl.classList.toggle("active", i === idx));
      document.querySelectorAll(".hero-dots .dot").forEach((d, i) => d.classList.toggle("active", i === idx));
    });
  });

  // Hero Play buttons
  document.querySelectorAll(".btn-hero-play").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-id");
      const feat = window.GPTR_DATA.featured.find(f => f.id === id);
      if (feat) {
        window.openVideoPlayer({
          title: feat.title,
          epg: `${feat.category} • ${feat.year}`,
          logo: feat.poster,
          streamUrl: feat.streamUrl
        });
      }
    });
  });

  // Video Player OSD and Touch Gestures
  const video = document.getElementById("mainVideoPlayer");
  const centerPlayIcon = document.getElementById("osdCenterPlayIcon");
  const backBtn = document.getElementById("osdBackBtn");
  const topDrawerBtn = document.getElementById("osdTopDrawerBtn");
  const closeDrawerBtn = document.getElementById("closeDrawerBtn");
  const aspectBtn = document.getElementById("osdAspectBtn");
  const pipBtn = document.getElementById("osdPipBtn");
  const fsBtn = document.getElementById("osdFullscreenBtn");

  video?.addEventListener("play", () => {
    if (centerPlayIcon) centerPlayIcon.innerHTML = '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>';
    window.updatePlayerDiagnostics();
  });

  video?.addEventListener("pause", () => {
    if (centerPlayIcon) centerPlayIcon.innerHTML = '<polygon points="5 3 19 12 5 21 5 3"/>';
    window.updatePlayerDiagnostics();
  });

  video?.addEventListener("timeupdate", () => {
    const bar = document.getElementById("osdProgressBar");
    const timeDisp = document.getElementById("osdTimeDisplay");
    const container = document.getElementById("videoContainer");
    const isVod = Number.isFinite(video.duration) && video.duration > 0;

    container?.classList.toggle("is-live", !isVod);
    if (isVod) {
      if (bar) bar.value = (video.currentTime / video.duration) * 100;
      if (timeDisp) timeDisp.textContent = `${formatTime(video.currentTime)} / ${formatTime(video.duration)}`;
    } else {
      if (timeDisp) {
        timeDisp.textContent = Number.isFinite(video.currentTime) && video.currentTime > 0
          ? formatTime(video.currentTime)
          : "";
      }
    }
  });

  document.getElementById("osdProgressBar")?.addEventListener("input", (e) => {
    if (Number.isFinite(video.duration) && video.duration > 0) {
      video.currentTime = (e.target.value / 100) * video.duration;
    }
  });

  document.getElementById("osdVolumeSlider")?.addEventListener("input", (e) => {
    window.setPlayerVolume(e.target.value);
  });

  aspectBtn?.addEventListener("click", () => {
    s.aspectRatioIndex = (s.aspectRatioIndex + 1) % s.aspectRatios.length;
    const mode = s.aspectRatios[s.aspectRatioIndex];
    window.setPlayerAspectRatio(mode);
  });

  // Support standard Picture-in-Picture and Safari's native video presentation mode.
  const togglePlayerPiP = async () => {
    try {
      if (document.pictureInPictureElement) {
        if (typeof document.exitPictureInPicture === "function") {
          await document.exitPictureInPicture();
        }
        return;
      }

      if (video.webkitPresentationMode && typeof video.webkitSetPresentationMode === "function") {
        const nextMode = video.webkitPresentationMode === "picture-in-picture" ? "inline" : "picture-in-picture";
        video.webkitSetPresentationMode(nextMode);
        return;
      }

      if (video.disablePictureInPicture) {
        console.info("[Player] Picture-in-Picture is disabled for this video.");
        return;
      }

      if (document.pictureInPictureEnabled && typeof video.requestPictureInPicture === "function") {
        await video.requestPictureInPicture();
        return;
      }

      console.info("[Player] Picture-in-Picture is not supported by this browser.");
    } catch (error) {
      console.warn("[Player] Picture-in-Picture request failed:", error);
    }
  };

  pipBtn?.addEventListener("click", togglePlayerPiP);

  // Use the standard Fullscreen API where available, with Safari/iOS video fallback.
  const togglePlayerFullscreen = async () => {
    if (document.fullscreenElement) {
      if (document.exitFullscreen) {
        try { await document.exitFullscreen(); }
        catch (error) { console.warn("[Player] Could not exit fullscreen:", error); }
      }
      return;
    }

    // iPhone Safari exposes native fullscreen on the video element rather than the page.
    if (typeof video.webkitEnterFullscreen === "function" && !document.fullscreenEnabled) {
      try { video.webkitEnterFullscreen(); }
      catch (error) { console.warn("[Player] Native video fullscreen unavailable:", error); }
      return;
    }

    const fullscreenTarget = document.getElementById("videoPlayerModal") || video;
    if (typeof fullscreenTarget.requestFullscreen === "function") {
      try { await fullscreenTarget.requestFullscreen(); }
      catch (error) {
        console.warn("[Player] Fullscreen request was rejected:", error);
        if (typeof video.webkitEnterFullscreen === "function") {
          try { video.webkitEnterFullscreen(); }
          catch (fallbackError) { console.warn("[Player] Native fullscreen fallback failed:", fallbackError); }
        }
      }
    } else if (typeof video.webkitEnterFullscreen === "function") {
      try { video.webkitEnterFullscreen(); }
      catch (error) { console.warn("[Player] Native video fullscreen unavailable:", error); }
    }
  };

  fsBtn?.addEventListener("click", togglePlayerFullscreen);

  backBtn?.addEventListener("click", window.closeVideoPlayer);
  topDrawerBtn?.addEventListener("click", () => document.getElementById("channelDrawer")?.classList.toggle("open"));
  closeDrawerBtn?.addEventListener("click", () => document.getElementById("channelDrawer")?.classList.remove("open"));

  // Touch & Double-Tap Gesture Controller on Video Container
  let lastTapTime = 0;
  let singleTapTimer = null;
  const videoContainer = document.getElementById("videoContainer");
  if (videoContainer) {
    videoContainer.addEventListener("click", (e) => {
      // Ignore clicks on controls, buttons, drawer, settings modal
      if (e.target.closest("button") || e.target.closest("input") || e.target.closest(".channel-drawer") || e.target.closest(".player-settings-modal") || e.target.closest(".player-status-actions")) {
        return;
      }

      const currentTime = Date.now();
      const tapDiff = currentTime - lastTapTime;
      const rect = videoContainer.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const width = rect.width;

      if (tapDiff < 320) {
        // Double tap!
        clearTimeout(singleTapTimer);
        singleTapTimer = null;

        const isVod = Number.isFinite(video?.duration) && video.duration > 0;
        if (isVod && clickX < width * 0.42) {
          // Left side: seek -10s (VOD only)
          window.seekPlayer(-10);
          const ind = document.getElementById("touchSeekLeft");
          if (ind) {
            ind.classList.remove("active");
            void ind.offsetWidth;
            ind.classList.add("active");
            setTimeout(() => ind.classList.remove("active"), 500);
          }
        } else if (isVod && clickX > width * 0.58) {
          // Right side: seek +10s (VOD only)
          window.seekPlayer(10);
          const ind = document.getElementById("touchSeekRight");
          if (ind) {
            ind.classList.remove("active");
            void ind.offsetWidth;
            ind.classList.add("active");
            setTimeout(() => ind.classList.remove("active"), 500);
          }
        } else {
          // Toggle play/pause
          window.togglePlayPause();
        }
      } else {
        // Single tap: toggle OSD
        singleTapTimer = setTimeout(() => {
          const osd = document.querySelector(".video-osd");
          if (osd) {
            if (osd.classList.contains("hidden")) {
              showOSD();
            } else {
              osd.classList.add("hidden");
            }
          }
        }, 280);
      }
      lastTapTime = currentTime;
    });
  }

  // Periodic Diagnostics updater (every 2.5s)
  setInterval(() => {
    const modal = document.getElementById("playerSettingsModal");
    if (modal && modal.classList.contains("active")) {
      window.updatePlayerDiagnostics();
    }
  }, 2500);

  // Music Player Events
  s.audioElement.addEventListener("timeupdate", () => {
    const cur = s.audioElement.currentTime;
    const dur = s.audioElement.duration || 1;
    const prog = document.getElementById("musicProgress");
    const tCur = document.getElementById("musicTimeCurrent");
    const tTot = document.getElementById("musicTimeTotal");

    if (prog) prog.value = (cur / dur) * 100;
    if (tCur) tCur.textContent = formatTime(cur);
    if (tTot) tTot.textContent = formatTime(dur);

    // Lyrics sync
    if (s.currentTrack?.lyrics) {
      const lyrics = s.currentTrack.lyrics;
      let activeIdx = 0;
      for (let i = 0; i < lyrics.length; i++) {
        if (cur >= lyrics[i].time) activeIdx = i;
      }
      if (activeIdx !== s.currentLyricIndex) {
        s.currentLyricIndex = activeIdx;
        const lines = document.getElementById("lyricsScroll")?.querySelectorAll(".lyrics-line");
        if (lines) {
          lines.forEach((l, idx) => {
            l.classList.toggle("active", idx === activeIdx);
            if (idx === activeIdx) l.scrollIntoView({ behavior: "smooth", block: "center" });
          });
        }
      }
    }
  });

  document.getElementById("musicPlayBtn")?.addEventListener("click", () => {
    if (s.isPlayingMusic) {
      s.audioElement.pause();
      s.isPlayingMusic = false;
      document.getElementById("musicPlayBtn").textContent = "▶";
    } else {
      s.audioElement.play();
      s.isPlayingMusic = true;
      document.getElementById("musicPlayBtn").textContent = "⏸";
    }
  });

  // Keyboard Shortcuts (TV Remote support)
  window.addEventListener("keydown", (e) => {
    if (["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) return;
    const playerModal = document.getElementById("videoPlayerModal");
    if (playerModal && playerModal.classList.contains("active")) {
      switch (e.key) {
        case "Escape":
        case "Backspace":
          window.closeVideoPlayer();
          break;
        case " ":
        case "Enter":
          if (video.paused) video.play();
          else video.pause();
          showOSD();
          break;
        case "ArrowUp":
          e.preventDefault();
          s.currentChannelIndex = (s.currentChannelIndex - 1 + s.channels.length) % s.channels.length;
          const prevCh = s.channels[s.currentChannelIndex];
          window.openVideoPlayer({ title: prevCh.name, epg: prevCh.category, logo: prevCh.logo, streamUrl: prevCh.streamUrl, channelId: prevCh.id });
          break;
        case "ArrowDown":
          e.preventDefault();
          s.currentChannelIndex = (s.currentChannelIndex + 1) % s.channels.length;
          const nextCh = s.channels[s.currentChannelIndex];
          window.openVideoPlayer({ title: nextCh.name, epg: nextCh.category, logo: nextCh.logo, streamUrl: nextCh.streamUrl, channelId: nextCh.id });
          break;
        case "ArrowLeft":
          e.preventDefault();
          video.currentTime = Math.max(0, video.currentTime - 10);
          showOSD();
          break;
        case "ArrowRight":
          e.preventDefault();
          video.currentTime = Math.min(video.duration || 99999, video.currentTime + 10);
          showOSD();
          break;
        case "f":
        case "F":
          togglePlayerFullscreen();
          break;
        case "m":
        case "M":
          video.muted = !video.muted;
          showOSD();
          break;
      }
    } else {
      if (e.key === "Escape") window.closeDetailModal();
    }
  });

  // Unified Global Search (Works across Home, Live TV, Movies, Series, Sports, Music & Provider VOD/Series)
  let remoteSearchTimer = null;
  let remoteSearchSeq = 0;

  function formatVodSearchItem(item) {
    const extension = /^[a-z0-9]{2,5}$/i.test(String(item.container_extension || "")) ? item.container_extension : "mp4";
    const poster = safeMediaImageUrl(item.stream_icon);
    return {
      id: "vod_" + item.stream_id,
      stream_id: item.stream_id,
      title: item.name || "Untitled movie",
      genre: item.category_name || "Movies",
      categoryId: String(item.category_id || ""),
      year: (String(item.name || "").match(/\((\d{4})\)/) || [])[1] || "",
      rating: item.rating || "N/A",
      poster,
      backdrop: poster,
      streamUrl: `/stream/movie/${encodeURIComponent(item.stream_id)}.${extension}`,
      synopsis: item.plot || "",
      description: item.plot || "",
      quality: /4K/i.test(item.name || "") ? "4K" : (/FHD/i.test(item.name || "") ? "FHD" : ""),
      duration: item.duration || (Number(item.duration_secs) > 0 ? formatTime(Number(item.duration_secs)) : "")
    };
  }

  function formatSeriesSearchItem(item) {
    const poster = safeMediaImageUrl(item.cover);
    return {
      id: "ser_" + item.series_id,
      series_id: item.series_id,
      title: item.name || "Untitled series",
      genre: item.category_name || "Series",
      categoryId: String(item.category_id || ""),
      seasonsCount: item.seasons_count || null,
      rating: item.rating || "N/A",
      poster,
      backdrop: poster,
      synopsis: item.plot || "",
      description: item.plot || ""
    };
  }

  function mergeMediaItems(targetList, incoming) {
    const existingIds = new Set(targetList.map(x => x.id));
    incoming.forEach(item => {
      if (!existingIds.has(item.id)) {
        targetList.push(item);
        existingIds.add(item.id);
      }
    });
  }

  function renderUnifiedSearchView(rawQuery, isLoadingRemote = false) {
    const q = rawQuery.trim().toLowerCase();
    document.querySelectorAll(".content-view").forEach(view => {
      view.classList.toggle("active", view.id === "view-search");
    });

    const titleEl = document.getElementById("searchResultsTitle");
    const metaEl = document.getElementById("searchResultsMeta");
    const chSection = document.getElementById("searchChannelsSection");
    const chGrid = document.getElementById("searchChannelGrid");
    const chCount = document.getElementById("searchChannelsCount");
    const movSection = document.getElementById("searchMoviesSection");
    const movGrid = document.getElementById("searchMovieGrid");
    const movCount = document.getElementById("searchMoviesCount");
    const serSection = document.getElementById("searchSeriesSection");
    const serGrid = document.getElementById("searchSeriesGrid");
    const serCount = document.getElementById("searchSeriesCount");
    const emptyEl = document.getElementById("searchEmptyState");

    const chMatches = s.channels.filter(c =>
      String(c.name || "").toLowerCase().includes(q) ||
      String(c.category || "").toLowerCase().includes(q) ||
      String(c.num || "").toLowerCase().includes(q)
    );
    const movMatches = s.movies.filter(m =>
      String(m.title || "").toLowerCase().includes(q) ||
      String(m.genre || "").toLowerCase().includes(q)
    );
    const serMatches = s.series.filter(ser =>
      String(ser.title || "").toLowerCase().includes(q) ||
      String(ser.genre || "").toLowerCase().includes(q)
    );

    if (titleEl) titleEl.innerHTML = `<span></span> Results for "${escapeHtml(rawQuery.trim())}"`;
    if (metaEl) {
      const total = chMatches.length + movMatches.length + serMatches.length;
      metaEl.textContent = isLoadingRemote
        ? `Found ${total.toLocaleString()} matches so far • Searching full movie & series catalogue...`
        : `${chMatches.length.toLocaleString()} Channels • ${movMatches.length.toLocaleString()} Movies • ${serMatches.length.toLocaleString()} Series`;
    }

    if (chSection && chGrid && chCount) {
      if (chMatches.length > 0) {
        chSection.style.display = "block";
        chCount.textContent = chMatches.length.toLocaleString();
        const visibleChannels = chMatches.slice(0, 60);
        chGrid.innerHTML = visibleChannels.map((ch, idx) => `
          <div class="channel-card" data-search-ch-idx="${idx}" tabindex="0" role="button">
            <div class="channel-card-top">
              <div class="channel-logo-wrap">
                <img class="channel-logo" src="${escapeHtml(safeMediaImageUrl(ch.logo))}" alt="${escapeHtml(ch.name)}" loading="lazy" onerror="this.onerror=null;this.src='img/logo.png'">
              </div>
              <div class="channel-badges">
                <span class="badge badge-red">LIVE</span>
              </div>
            </div>
            <div class="channel-info">
              <h3 class="channel-name" title="${escapeHtml(ch.name)}">${escapeHtml(ch.name)}</h3>
              <span class="channel-category">${escapeHtml(ch.category || "Live TV")} • ${escapeHtml(ch.quality || "HD")}</span>
            </div>
          </div>
        `).join("");
        chGrid.querySelectorAll("[data-search-ch-idx]").forEach(card => {
          const openCh = () => {
            const ch = visibleChannels[Number(card.dataset.searchChIdx)];
            if (!ch) return;
            const fullIdx = s.channels.findIndex(x => x.id === ch.id);
            if (fullIdx >= 0) s.currentChannelIndex = fullIdx;
            window.openVideoPlayer({
              title: ch.name,
              epg: ch.category || "Live Stream",
              logo: safeMediaImageUrl(ch.logo),
              streamUrl: ch.streamUrl,
              directUrl: ch.directUrl || "",
              channelId: ch.id,
              stream_id: ch.stream_id || ""
            });
          };
          card.addEventListener("click", openCh);
          card.addEventListener("keydown", ev => {
            if (ev.key === "Enter" || ev.key === " ") {
              ev.preventDefault();
              openCh();
            }
          });
        });
      } else {
        chSection.style.display = "none";
        chGrid.innerHTML = "";
      }
    }

    if (movSection && movGrid && movCount) {
      if (movMatches.length > 0) {
        movSection.style.display = "block";
        movCount.textContent = movMatches.length.toLocaleString();
        renderMediaCards(movGrid, movMatches.slice(0, 48), "movie");
      } else {
        movSection.style.display = "none";
        movGrid.innerHTML = "";
      }
    }

    if (serSection && serGrid && serCount) {
      if (serMatches.length > 0) {
        serSection.style.display = "block";
        serCount.textContent = serMatches.length.toLocaleString();
        renderMediaCards(serGrid, serMatches.slice(0, 48), "series");
      } else {
        serSection.style.display = "none";
        serGrid.innerHTML = "";
      }
    }

    if (emptyEl) {
      const hasAny = chMatches.length > 0 || movMatches.length > 0 || serMatches.length > 0;
      if (!hasAny && !isLoadingRemote) {
        emptyEl.style.display = "block";
        emptyEl.innerHTML = `<h3>No results found for "${escapeHtml(rawQuery.trim())}"</h3><p style="margin-top:8px;">Try another channel, movie, or series name.</p>`;
      } else {
        emptyEl.style.display = "none";
      }
    }
  }

  function fetchRemoteCatalogSearch(rawQuery, scope = "all") {
    const seq = ++remoteSearchSeq;
    const q = rawQuery.trim();
    if (q.length < 2) return;

    fetch(`/api/catalog/search?q=${encodeURIComponent(q)}&scope=${encodeURIComponent(scope)}&limit=40`, { credentials: "same-origin" })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (!data || seq !== remoteSearchSeq) return;
        const currentInput = (document.getElementById("globalSearch")?.value || "").trim();
        if (!currentInput || currentInput.toLowerCase() !== q.toLowerCase()) return;

        if (Array.isArray(data.vod) && data.vod.length > 0) {
          mergeMediaItems(s.movies, data.vod.map(formatVodSearchItem));
        }
        if (Array.isArray(data.series) && data.series.length > 0) {
          mergeMediaItems(s.series, data.series.map(formatSeriesSearchItem));
        }

        if (s.currentTab === "movies") {
          const ql = q.toLowerCase();
          const filtered = s.movies.filter(m =>
            String(m.title || "").toLowerCase().includes(ql) ||
            String(m.genre || "").toLowerCase().includes(ql)
          );
          const grid = document.getElementById("movieGrid");
          if (grid) {
            if (filtered.length > 0) renderMediaCards(grid, filtered, "movie");
            else grid.innerHTML = `<p class="empty-state">No movies match "${escapeHtml(q)}".</p>`;
          }
        } else if (s.currentTab === "series") {
          const ql = q.toLowerCase();
          const filtered = s.series.filter(ser =>
            String(ser.title || "").toLowerCase().includes(ql) ||
            String(ser.genre || "").toLowerCase().includes(ql)
          );
          const grid = document.getElementById("seriesGrid");
          if (grid) {
            if (filtered.length > 0) renderMediaCards(grid, filtered, "series");
            else grid.innerHTML = `<p class="empty-state">No series match "${escapeHtml(q)}".</p>`;
          }
        } else if (!["live", "sports", "music"].includes(s.currentTab)) {
          renderUnifiedSearchView(q, false);
        }
      })
      .catch(err => console.warn("[SEARCH] Remote catalog search skipped:", err));
  }

  window.performGlobalSearch = function(rawQuery, immediate = false) {
    const query = String(rawQuery || "");
    const q = query.trim().toLowerCase();
    const clearBtn = document.getElementById("clearGlobalSearch");
    if (clearBtn) clearBtn.style.display = query.length > 0 ? "flex" : "none";

    clearTimeout(remoteSearchTimer);

    if (!q) {
      remoteSearchSeq++;
      document.querySelectorAll(".content-view").forEach(view => {
        view.classList.toggle("active", view.id === `view-${s.currentTab}`);
      });
      if (s.currentTab === "live") {
        s.liveCurrentPage = 1;
        renderLiveChannels(s.activeCategory || "All", "");
      } else if (s.currentTab === "movies") {
        renderMovies(s.activeMovieGenre || "All");
      } else if (s.currentTab === "series") {
        renderSeries(s.activeSeriesGenre || "All");
      } else if (s.currentTab === "sports") {
        renderCricketSection("");
      } else if (s.currentTab === "music") {
        renderMusicSection("");
      }
      return;
    }

    if (s.currentTab === "live") {
      s.liveCurrentPage = 1;
      renderLiveChannels(s.activeCategory || "All", query);
      return;
    }

    if (s.currentTab === "sports") {
      renderCricketSection(query);
      return;
    }

    if (s.currentTab === "music") {
      renderMusicSection(query);
      return;
    }

    if (s.currentTab === "movies") {
      const filtered = s.movies.filter(m =>
        String(m.title || "").toLowerCase().includes(q) ||
        String(m.genre || "").toLowerCase().includes(q)
      );
      const grid = document.getElementById("movieGrid");
      if (grid) {
        if (filtered.length > 0) renderMediaCards(grid, filtered, "movie");
        else grid.innerHTML = q.length >= 2
          ? '<p class="empty-state">Searching provider movie catalogue…</p>'
          : `<p class="empty-state">No movies match "${escapeHtml(query.trim())}".</p>`;
      }
      if (q.length >= 2) {
        if (immediate) fetchRemoteCatalogSearch(query, "vod");
        else remoteSearchTimer = setTimeout(() => fetchRemoteCatalogSearch(query, "vod"), 260);
      }
      return;
    }

    if (s.currentTab === "series") {
      const filtered = s.series.filter(ser =>
        String(ser.title || "").toLowerCase().includes(q) ||
        String(ser.genre || "").toLowerCase().includes(q)
      );
      const grid = document.getElementById("seriesGrid");
      if (grid) {
        if (filtered.length > 0) renderMediaCards(grid, filtered, "series");
        else grid.innerHTML = q.length >= 2
          ? '<p class="empty-state">Searching provider series catalogue…</p>'
          : `<p class="empty-state">No series match "${escapeHtml(query.trim())}".</p>`;
      }
      if (q.length >= 2) {
        if (immediate) fetchRemoteCatalogSearch(query, "series");
        else remoteSearchTimer = setTimeout(() => fetchRemoteCatalogSearch(query, "series"), 260);
      }
      return;
    }

    // Home, Bigg Boss, Codes, Settings -> Unified Search View
    renderUnifiedSearchView(query, q.length >= 2);
    if (q.length >= 2) {
      if (immediate) fetchRemoteCatalogSearch(query, "all");
      else remoteSearchTimer = setTimeout(() => fetchRemoteCatalogSearch(query, "all"), 260);
    }
  };

  const globalSearchInput = document.getElementById("globalSearch");
  const clearGlobalSearchBtn = document.getElementById("clearGlobalSearch");
  const resetGlobalSearchBtn = document.getElementById("btnResetGlobalSearch");

  globalSearchInput?.addEventListener("input", (e) => {
    window.performGlobalSearch(e.target.value, false);
  });

  globalSearchInput?.addEventListener("search", (e) => {
    window.performGlobalSearch(e.target.value, true);
  });

  globalSearchInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      window.performGlobalSearch(globalSearchInput.value, true);
      globalSearchInput.blur();
    } else if (e.key === "Escape") {
      globalSearchInput.value = "";
      window.performGlobalSearch("", true);
      globalSearchInput.blur();
    }
  });

  const resetSearchAction = () => {
    if (globalSearchInput) globalSearchInput.value = "";
    window.performGlobalSearch("", true);
  };
  clearGlobalSearchBtn?.addEventListener("click", resetSearchAction);
  resetGlobalSearchBtn?.addEventListener("click", resetSearchAction);

  // Initial Renders
  // Catalogue categories are loaded only after provider authentication.

  renderHomeView();
  renderLiveChannels();
  renderMovies();
  renderSeries();
  renderMusicSection();
  renderBiggBoss();
  renderCricketSection();
  renderAccessCodes();

  // Access-code buttons invoke validation directly from their HTML onclick handlers.
});

window.openAccessCodeModal = function() {
  document.getElementById("accessCodeModal")?.classList.add("active");
  document.getElementById("modalAccessCodeInput")?.focus();
};

window.closeAccessCodeModal = function() {
  document.getElementById("accessCodeModal")?.classList.remove("active");
};

window.loadUnlockedCatalog = async function(session, code, allowAuthRefresh = true) {
  const s = window.GPTR_APP.state;
  s.isLoadingCatalog = true;
  s.channels = [];
  s.movies = [];
  s.series = [];
  s.vodCategories = [];
  s.seriesCategories = [];
  s.loadedMovieCategories = new Set();
  s.loadedSeriesCategories = new Set();
  renderLiveBanner();

  const fetchJson = async (path) => {
    const response = await fetch(path, { credentials: "same-origin" });
    if (!response.ok) throw new Error(`Catalogue request failed (${response.status}).`);
    return response.json();
  };

  try {
    let liveCategories;
    try {
      const response = await fetch("/api/catalog/live-categories", { credentials: "same-origin" });
      if (response.status === 401 && allowAuthRefresh && code) {
        const authRes = await fetch("/api/iptv/validate-code", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code })
        });
        if (authRes.ok) {
          const authData = await authRes.json();
          if (authData.success) {
            const { xtreamUsername, xtreamPassword, ...safeSession } = authData;
            s.activeCode = code;
            s.session = safeSession;
            localStorage.setItem("gptrtv_active_code", code);
            localStorage.setItem("gptrtv_session", JSON.stringify(safeSession));
            return await window.loadUnlockedCatalog(safeSession, code, false);
          }
        }
        s.activeCode = null;
        s.session = null;
        localStorage.removeItem("gptrtv_active_code");
        localStorage.removeItem("gptrtv_session");
        throw new Error("Your session expired. Please enter your access code again.");
      }
      if (!response.ok) throw new Error(`Live categories unavailable (${response.status}).`);
      liveCategories = await response.json();
      if (!Array.isArray(liveCategories)) throw new Error("Invalid live category response.");
      s.liveCategories = liveCategories;
    } catch (error) {
      if (error.message === "Your session expired. Please enter your access code again.") throw error;
      console.warn("[CATALOG] Live categories unavailable:", error);
      liveCategories = [];
    }

    const liveCategoryNames = new Map(
      liveCategories.map(category => [String(category.category_id), category.category_name])
    );

    try {
      const streams = await fetchJson("/api/catalog/live-streams");
      if (!Array.isArray(streams)) throw new Error("Invalid live stream response.");
      s.channels = streams.filter(item => item && item.stream_id != null).map(item => ({
        id: "xtream_" + item.stream_id,
        stream_id: item.stream_id,
        num: item.num,
        name: item.name || "Unnamed channel",
        category: liveCategoryNames.get(String(item.category_id)) || "Uncategorised",
        categoryId: item.category_id,
        logo: safeMediaImageUrl(item.stream_icon),
        streamUrl: `/stream/live/${encodeURIComponent(item.stream_id)}.m3u8`,
        directUrl: `/stream/live/${encodeURIComponent(item.stream_id)}.m3u8`,
        quality: /4K/i.test(item.name || "") ? "4K" : (/FHD/i.test(item.name || "") ? "FHD" : "HD"),
        epg: null
      }));
      s.unlockedChannelsCount = s.channels.length;
    } catch (error) {
      console.warn("[CATALOG] Live streams unavailable:", error);
    }

    try {
      const [vodResult, seriesResult] = await Promise.allSettled([
        fetchJson("/api/catalog/vod-categories"),
        fetchJson("/api/catalog/series-categories")
      ]);
      if (vodResult.status === "fulfilled" && Array.isArray(vodResult.value)) {
        s.vodCategories = vodResult.value;
      } else if (vodResult.status === "rejected") {
        console.warn("[CATALOG] Movie categories unavailable:", vodResult.reason);
      }
      if (seriesResult.status === "fulfilled" && Array.isArray(seriesResult.value)) {
        s.seriesCategories = seriesResult.value;
      } else if (seriesResult.status === "rejected") {
        console.warn("[CATALOG] Series categories unavailable:", seriesResult.reason);
      }
    } catch (error) {
      console.warn("[CATALOG] VOD/series categories unavailable:", error);
    }

    updateDOMBadges();
    renderLiveChannels("All");
    renderMovies();
    renderSeries();
    renderHomeView();

    // Movie and series streams are fetched only when the user selects a category.
    // This keeps login lightweight and avoids downloading large catalogues unnecessarily.
  } catch (error) {
    console.error("[CATALOG] Load failed:", error);
    if (error.message === "Your session expired. Please enter your access code again.") {
      const status = document.getElementById("codeStatusMsg");
      if (status) status.textContent = error.message;
    }
  } finally {
    s.isLoadingCatalog = false;
    updateDOMBadges();
    renderLiveBanner();
    renderLiveChannels(s.activeCategory || "All");
    renderHomeView();
    renderMovies(s.activeMovieGenre || "All");
    renderSeries(s.activeSeriesGenre || "All");
    renderCricketSection();
    renderBiggBoss();
    renderMusicSection();
    renderAccessCodes();
  }
};

window.activateAccessCode = async function(inputVal, statusElId) {
  const code = (inputVal || "").trim().toUpperCase();
  const statusEl = document.getElementById(statusElId);
  if (!code) {
    if (statusEl) {
      statusEl.style.color = "#EF4444";
      statusEl.textContent = "Please enter an access code.";
    }
    return;
  }

  if (statusEl) {
    statusEl.style.color = "#38BDF8";
    statusEl.textContent = `Validating code "${code}" with GPTR server...`;
  }

  try {
    const res = await fetch("/api/iptv/validate-code", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code })
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const errMsg = errData.error || "Invalid code. Please check and try again.";
      if (statusEl) {
        statusEl.style.color = "#EF4444";
        statusEl.textContent = `✗ ${errMsg}`;
      }
      return; // DO NOT UNLOCK!
    }

    const data = await res.json();
    console.log("Access code validated successfully.");

    if (!data.success) {
      if (statusEl) {
        statusEl.style.color = "#EF4444";
        statusEl.textContent = "✗ Invalid code response from server.";
      }
      return;
    }

    const s = window.GPTR_APP.state;
    const { xtreamUsername, xtreamPassword, ...safeSession } = data;
    s.activeCode = code;
    s.session = safeSession;
    localStorage.setItem("gptrtv_active_code", code);
    localStorage.setItem("gptrtv_session", JSON.stringify(safeSession));

    const newCodeEntry = {
      code: code,
      name: data.name || "Subscriber",
      provider: data.provider || "Connected provider",
      activatedAt: new Date().toLocaleDateString(),
      expiresAt: data.exp_date || data.expiry || "Not supplied by provider",
      status: "ACTIVE",
      unlockedChannels: null,
      server: "Protected server connection"
    };

    s.accessCodes = [newCodeEntry, ...s.accessCodes.filter(c => c.code !== code)];
    localStorage.setItem("gptrtv_access_codes", JSON.stringify(s.accessCodes));

    if (statusEl) {
      statusEl.style.color = "#10B981";
      statusEl.textContent = `✓ Code verified! Welcome, ${data.name || "subscriber"}. Loading your provider catalogue...`;
    }

    // Unlock full library
    await window.loadUnlockedCatalog(data, code);

    setTimeout(() => {
      window.closeAccessCodeModal();
      if (statusEl) statusEl.textContent = "";
      // Immediately switch to Live TV tab so the user sees all the channels!
      window.switchTab("live");
    }, 1200);

  } catch (err) {
    console.error("Auth error:", err);
    if (statusEl) {
      statusEl.style.color = "#EF4444";
      statusEl.textContent = `✗ Connection error: ${err.message}`;
    }
  }
};

window.removeAccessCode = function(code) {
  const s = window.GPTR_APP.state;
  s.accessCodes = s.accessCodes.filter(c => c.code !== code);
  localStorage.setItem("gptrtv_access_codes", JSON.stringify(s.accessCodes));
  if (s.activeCode === code) {
    s.activeCode = null;
    s.session = null;
    localStorage.removeItem("gptrtv_active_code");
    localStorage.removeItem("gptrtv_session");
    s.channels = [];
    s.movies = [];
    s.series = [];
    s.vodCategories = [];
    s.seriesCategories = [];
    s.loadedMovieCategories = new Set();
    s.loadedSeriesCategories = new Set();
    renderLiveBanner();
    updateDOMBadges();
    renderLiveChannels("All");
    renderHomeView();
    renderMovies("All");
    renderSeries("All");
    renderCricketSection();
    renderBiggBoss();
    renderMusicSection();
  }
  renderAccessCodes();
};

function renderAccessCodes() {
  const s = window.GPTR_APP.state;
  const list = document.getElementById("activatedCodesList");
  if (!list) return;

  if (s.accessCodes.length === 0) {
    list.innerHTML = `
      <div style="text-align: center; padding: 24px 10px; color: var(--text-muted); background: rgba(0,0,0,0.2); border-radius: var(--radius-md);">
        <div style="font-size: 1.5rem; margin-bottom: 6px;">🔒</div>
        <strong>No codes activated yet</strong>
        <div style="font-size: 0.8rem; margin-top: 4px;">Enter your subscription access code to connect to the provider catalogue.</div>
      </div>
    `;
    return;
  }

  list.innerHTML = s.accessCodes.map(c => `
    <div class="code-card">
      <div>
        <div style="display: flex; align-items: center; gap: 8px;">
          <span class="code-text">${c.code}</span>
          <span class="badge-active">${c.status}</span>
        </div>
        <div style="font-size: 0.8rem; color: var(--text-muted); margin-top: 4px;">
          ${c.name ? `User: <strong>${escapeHtml(c.name)}</strong> • ` : ""}${escapeHtml(c.provider || "Connected provider")} • <strong>${Number.isFinite(c.unlockedChannels) ? c.unlockedChannels.toLocaleString() + " Channels" : "Catalogue synced on connection"}</strong>
        </div>
      </div>
      <button class="btn-secondary" style="padding: 6px 12px; font-size: 0.78rem; border-color: rgba(239, 68, 68, 0.4); color: #EF4444;" onclick="window.removeAccessCode('${c.code}')">
        Remove
      </button>
    </div>
  `).join("");
}

// Auto-activate saved valid code or session on startup
document.addEventListener("DOMContentLoaded", () => {
  const s = window.GPTR_APP.state;
  if (s.activeCode && s.session) {
    console.log(`[STARTUP] Auto-loading active session for code: ${s.activeCode}`);
    window.loadUnlockedCatalog(s.session, s.activeCode);
  } else {
    updateDOMBadges();
    renderLiveBanner();
  }
});

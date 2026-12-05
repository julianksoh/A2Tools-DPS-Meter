//! Hardened build: notify the UI if capture is unavailable. Never download or run a driver installer.
use crate::capture::pcap_capturer::PcapCapturer;
use tauri::Emitter;

pub fn offer(app: tauri::AppHandle, capturer: PcapCapturer) {
    drop(capturer);
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_secs(2)).await;
        let _ = app.emit("npcap-missing", ());
    });
}

// A from-scratch implementation of taskchampion's public `Server` trait
// (taskchampion::server::Server / re-exported as taskchampion::Server), backed by:
//  - raw emscripten_fetch HTTP transport (sync_fetch.rs)
//  - a from-scratch reimplementation of taskchampion's crypto envelope (sync_crypto.rs)
//
// This deliberately bypasses taskchampion's own (reqwest-based) `SyncServer`/`ServerConfig::Remote`
// entirely -- taskchampion's `server-sync`/`http` features pull in `reqwest`, which selects its
// wasm-bindgen/browser HTTP client via a bare `cfg(target_arch = "wasm32")` that also matches our
// `wasm32-unknown-emscripten` target and breaks the final Emscripten link (see
// patches/0005-taskchampion-lib.patch and the wiki writeup for the full investigation). This impl
// replicates taskchampion's exact wire protocol (endpoints, headers, status codes) against the
// real `src/server/sync/mod.rs` source as reference. Protocol match validated end-to-end in a
// standalone PoC against a real `taskchampion-sync-server` v0.7.2-pre instance (not a mock/echo
// server): bidirectional two-replica sync, and a wrong-secret rejection test, both passed in a
// real browser. See ~/wiki/taskwarrior-wasm-v350-upgrade.md, "Remote sync, round 2" section.
use crate::sync_crypto::{Cryptor, Sealed, Secret, Unsealed};
use crate::sync_fetch;
use async_trait::async_trait;
use taskchampion::server::{AddVersionResult, GetVersionResult, Server, SnapshotUrgency};
use taskchampion::{Error, Uuid};
type Result<T> = std::result::Result<T, Error>;

const HISTORY_SEGMENT_CONTENT_TYPE: &str = "application/vnd.taskchampion.history-segment";
const SNAPSHOT_CONTENT_TYPE: &str = "application/vnd.taskchampion.snapshot";

pub struct EmscriptenSyncServer {
    base_url: String,
    client_id: Uuid,
    cryptor: Cryptor,
}

impl EmscriptenSyncServer {
    pub fn new(url: String, client_id: Uuid, encryption_secret: Vec<u8>) -> anyhow::Result<Self> {
        let base_url = if url.ends_with('/') { url } else { format!("{url}/") };
        let cryptor = Cryptor::new(client_id.as_bytes(), &Secret(encryption_secret))
            .map_err(|e| anyhow::anyhow!("crypto init failed: {e}"))?;
        Ok(EmscriptenSyncServer { base_url, client_id, cryptor })
    }

    fn url(&self, path: &str) -> String {
        format!("{}{}", self.base_url, path)
    }
}

fn get_uuid_header(resp: &sync_fetch::Response, name: &str) -> anyhow::Result<Uuid> {
    let v = resp.header(name).ok_or_else(|| anyhow::anyhow!("missing header {name}"))?;
    Uuid::parse_str(v).map_err(|e| anyhow::anyhow!("bad uuid header {name}: {e}"))
}

fn get_snapshot_urgency(resp: &sync_fetch::Response) -> SnapshotUrgency {
    match resp.header("X-Snapshot-Request") {
        None => SnapshotUrgency::None,
        Some("urgency=low") => SnapshotUrgency::Low,
        Some("urgency=high") => SnapshotUrgency::High,
        Some(_) => SnapshotUrgency::None,
    }
}

#[async_trait(?Send)]
impl Server for EmscriptenSyncServer {
    async fn add_version(
        &mut self,
        parent_version_id: Uuid,
        history_segment: Vec<u8>,
    ) -> Result<(AddVersionResult, SnapshotUrgency)> {
        let url = self.url(&format!("v1/client/add-version/{parent_version_id}"));
        let unsealed = Unsealed { version_id: parent_version_id, payload: history_segment };
        let sealed = self
            .cryptor
            .seal(unsealed)
            .map_err(|e| Error::Server(format!("seal failed: {e}")))?;
        let client_id_str = self.client_id.to_string();
        let resp = sync_fetch::fetch(
            "POST",
            &url,
            &[
                ("Content-Type", HISTORY_SEGMENT_CONTENT_TYPE),
                ("X-Client-Id", &client_id_str),
            ],
            Some(&sealed.payload),
        )
        .map_err(Error::Server)?;

        if resp.status == 409 {
            let parent_version_id = get_uuid_header(&resp, "X-Parent-Version-Id")
                .map_err(|e| Error::Server(e.to_string()))?;
            return Ok((AddVersionResult::ExpectedParentVersion(parent_version_id), SnapshotUrgency::None));
        }
        if !(200..300).contains(&resp.status) {
            return Err(Error::Server(format!("add-version: HTTP {}", resp.status)));
        }
        let version_id =
            get_uuid_header(&resp, "X-Version-Id").map_err(|e| Error::Server(e.to_string()))?;
        Ok((AddVersionResult::Ok(version_id), get_snapshot_urgency(&resp)))
    }

    async fn get_child_version(&mut self, parent_version_id: Uuid) -> Result<GetVersionResult> {
        let url = self.url(&format!("v1/client/get-child-version/{parent_version_id}"));
        let client_id_str = self.client_id.to_string();
        let resp = sync_fetch::fetch("GET", &url, &[("X-Client-Id", &client_id_str)], None)
            .map_err(Error::Server)?;

        if resp.status == 404 {
            return Ok(GetVersionResult::NoSuchVersion);
        }
        if !(200..300).contains(&resp.status) {
            return Err(Error::Server(format!("get-child-version: HTTP {}", resp.status)));
        }
        let parent_version_id = get_uuid_header(&resp, "X-Parent-Version-Id")
            .map_err(|e| Error::Server(e.to_string()))?;
        let version_id =
            get_uuid_header(&resp, "X-Version-Id").map_err(|e| Error::Server(e.to_string()))?;
        if resp.header("Content-Type") != Some(HISTORY_SEGMENT_CONTENT_TYPE) {
            return Err(Error::Server("unexpected content-type".into()));
        }
        let sealed = Sealed { version_id: parent_version_id, payload: resp.body };
        let unsealed = self
            .cryptor
            .unseal(sealed)
            .map_err(|e| Error::Server(format!("unseal failed: {e}")))?;
        Ok(GetVersionResult::Version {
            version_id,
            parent_version_id,
            history_segment: unsealed.payload,
        })
    }

    async fn add_snapshot(&mut self, version_id: Uuid, snapshot: Vec<u8>) -> Result<()> {
        let url = self.url(&format!("v1/client/add-snapshot/{version_id}"));
        let unsealed = Unsealed { version_id, payload: snapshot };
        let sealed = self
            .cryptor
            .seal(unsealed)
            .map_err(|e| Error::Server(format!("seal failed: {e}")))?;
        let client_id_str = self.client_id.to_string();
        let resp = sync_fetch::fetch(
            "POST",
            &url,
            &[("Content-Type", SNAPSHOT_CONTENT_TYPE), ("X-Client-Id", &client_id_str)],
            Some(&sealed.payload),
        )
        .map_err(Error::Server)?;
        if !(200..300).contains(&resp.status) {
            return Err(Error::Server(format!("add-snapshot: HTTP {}", resp.status)));
        }
        Ok(())
    }

    async fn get_snapshot(&mut self) -> Result<Option<(Uuid, Vec<u8>)>> {
        let url = self.url("v1/client/snapshot");
        let client_id_str = self.client_id.to_string();
        let resp = sync_fetch::fetch("GET", &url, &[("X-Client-Id", &client_id_str)], None)
            .map_err(Error::Server)?;
        if resp.status == 404 {
            return Ok(None);
        }
        if !(200..300).contains(&resp.status) {
            return Err(Error::Server(format!("get-snapshot: HTTP {}", resp.status)));
        }
        let version_id =
            get_uuid_header(&resp, "X-Version-Id").map_err(|e| Error::Server(e.to_string()))?;
        if resp.header("Content-Type") != Some(SNAPSHOT_CONTENT_TYPE) {
            return Err(Error::Server("unexpected content-type".into()));
        }
        let sealed = Sealed { version_id, payload: resp.body };
        let unsealed = self
            .cryptor
            .unseal(sealed)
            .map_err(|e| Error::Server(format!("unseal failed: {e}")))?;
        Ok(Some((version_id, unsealed.payload)))
    }
}

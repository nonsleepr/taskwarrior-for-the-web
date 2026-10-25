// Standalone reimplementation of taskchampion 3.1.0's sync-protocol encryption envelope
// (src/server/encryption.rs), copied verbatim from the validated p2-crypto PoC.
use ring::{aead, pbkdf2, rand, rand::SecureRandom};
use uuid::Uuid;

const PBKDF2_ITERATIONS: u32 = 600_000;
const ENVELOPE_VERSION: u8 = 1;
const AAD_LEN: usize = 17;
const TASK_APP_ID: u8 = 1;

pub struct Cryptor {
    key: aead::LessSafeKey,
    rng: rand::SystemRandom,
}

#[derive(Debug)]
pub struct CryptoError(pub String);

impl std::fmt::Display for CryptoError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.0)
    }
}
impl std::error::Error for CryptoError {}

type Result<T> = std::result::Result<T, CryptoError>;

pub struct Secret(pub Vec<u8>);
impl AsRef<[u8]> for Secret {
    fn as_ref(&self) -> &[u8] {
        &self.0
    }
}

pub struct Unsealed {
    pub version_id: Uuid,
    pub payload: Vec<u8>,
}

pub struct Sealed {
    pub version_id: Uuid,
    pub payload: Vec<u8>,
}

impl Cryptor {
    pub fn new(salt: impl AsRef<[u8]>, secret: &Secret) -> Result<Self> {
        Ok(Cryptor {
            key: Self::derive_key(salt, secret)?,
            rng: rand::SystemRandom::new(),
        })
    }

    fn derive_key(salt: impl AsRef<[u8]>, secret: &Secret) -> Result<aead::LessSafeKey> {
        let mut key_bytes = vec![0u8; aead::CHACHA20_POLY1305.key_len()];
        pbkdf2::derive(
            pbkdf2::PBKDF2_HMAC_SHA256,
            std::num::NonZeroU32::new(PBKDF2_ITERATIONS).unwrap(),
            salt.as_ref(),
            secret.as_ref(),
            &mut key_bytes,
        );

        let unbound_key = aead::UnboundKey::new(&aead::CHACHA20_POLY1305, &key_bytes)
            .map_err(|e| CryptoError(format!("error while creating AEAD key: {e}")))?;
        Ok(aead::LessSafeKey::new(unbound_key))
    }

    pub fn seal(&self, payload: Unsealed) -> Result<Sealed> {
        let Unsealed { version_id, mut payload } = payload;

        let mut nonce_buf = [0u8; aead::NONCE_LEN];
        self.rng
            .fill(&mut nonce_buf)
            .map_err(|e| CryptoError(format!("error generating random nonce: {e}")))?;
        let nonce = aead::Nonce::assume_unique_for_key(nonce_buf);

        let aad = self.make_aad(version_id);

        let tag = self
            .key
            .seal_in_place_separate_tag(nonce, aad, &mut payload)
            .map_err(|e| CryptoError(format!("error while sealing: {e}")))?;
        payload.extend_from_slice(tag.as_ref());

        let mut buf = Vec::with_capacity(1 + nonce_buf.len() + payload.len());
        buf.push(ENVELOPE_VERSION);
        buf.extend_from_slice(&nonce_buf);
        buf.extend_from_slice(&payload);

        Ok(Sealed { version_id, payload: buf })
    }

    pub fn unseal(&self, payload: Sealed) -> Result<Unsealed> {
        let Sealed { version_id, payload } = payload;

        if payload.len() <= 1 + aead::NONCE_LEN {
            return Err(CryptoError("envelope is too small".into()));
        }
        let version = payload[0];
        if version != ENVELOPE_VERSION {
            return Err(CryptoError(format!("unrecognized encryption envelope version {version}")));
        }
        let nonce_bytes = &payload[1..1 + aead::NONCE_LEN];
        let ciphertext = &payload[1 + aead::NONCE_LEN..];

        let mut nonce = [0u8; aead::NONCE_LEN];
        nonce.copy_from_slice(nonce_bytes);
        let nonce = aead::Nonce::assume_unique_for_key(nonce);
        let aad = self.make_aad(version_id);

        let mut buf = ciphertext.to_vec();
        let plaintext = self
            .key
            .open_in_place(nonce, aad, buf.as_mut())
            .map_err(|e| CryptoError(format!("error while unsealing encrypted value: {e}")))?;

        Ok(Unsealed { version_id, payload: plaintext.to_vec() })
    }

    fn make_aad(&self, version_id: Uuid) -> aead::Aad<[u8; AAD_LEN]> {
        let mut aad = [0u8; AAD_LEN];
        aad[0] = TASK_APP_ID;
        aad[1..].copy_from_slice(version_id.as_bytes());
        aead::Aad::from(aad)
    }
}

"""Session-bound actors issued only after a fresh PostgreSQL session/profile read."""

import asyncio
import hashlib
import logging
import re
import secrets
from collections.abc import Callable, Mapping
from dataclasses import dataclass, replace
from datetime import UTC, datetime, timedelta
from typing import Literal
from uuid import UUID, uuid4
from weakref import WeakKeyDictionary

from psycopg import Error as PsycopgError
from psycopg.errors import UniqueViolation
from psycopg.rows import class_row

from .auth_attempts import AttemptLimiter
from .db import ConnectionPool, Transaction, iso_timestamp, transaction
from .devices import (
    DEVICE_RENEWAL_INTERVAL,
    DeviceMetadata,
    DeviceSessions,
    device_expiry,
    device_renewal,
)
from .errors import ActorError
from .models import Actor, SessionDevice, SessionInfo
from .passwords import PasswordVerifier, verify_password_hash
from .validation import js_trim, js_utf8, utf16_length, valid_password

ARTWORK_IDS = ("grove", "tide", "ember", "astral")
logger = logging.getLogger(__name__)


@dataclass(frozen=True, slots=True)
class _SessionRow:
    account_id: str
    username: str
    email: str
    avatar_id: str
    artwork_id: str
    expires_at: datetime
    created_at: datetime
    device_id: UUID | None
    device_name: str | None
    device_type: str | None
    last_seen_at: datetime | None


def _now() -> datetime:
    now = datetime.now(UTC)
    return now.replace(microsecond=now.microsecond // 1000 * 1000)


def hash_session_token(token: str) -> str:
    return hashlib.sha256(js_utf8(token)).hexdigest()


def valid_session_token(token: object) -> bool:
    return isinstance(token, str) and re.fullmatch(r"[A-Za-z0-9_-]{43}", token) is not None


class SessionAuth:
    def __init__(
        self,
        pool: ConnectionPool,
        demo_mode: bool = False,
        clock: Callable[[], datetime] = _now,
    ):
        self._pool = pool
        self.demo_mode = demo_mode
        self.now = clock
        # Like Node's WeakMap: identity, not DTO fields, establishes the issuer binding.
        # Only a digest is retained, and neither the digest nor token enters Actor/SessionInfo.
        self.__actors: WeakKeyDictionary[Actor, str] = WeakKeyDictionary()
        self.__oauth_actors: WeakKeyDictionary[Actor, str] = WeakKeyDictionary()

    async def oauth_actor(self, account_id: str) -> Actor:
        """Issue an actor for an account after the caller verified an OAuth token."""
        async with transaction(self._pool, read_only=True) as connection:
            cursor = await connection.execute(
                "SELECT account_id,username,email,avatar_id,artwork_id "
                "FROM user_profiles WHERE account_id=%s",
                (account_id,),
            )
            row = await cursor.fetchone()
        if row is None or (self.demo_mode and row[1] != "demo"):
            raise ActorError()
        actor = Actor(str(row[0]), str(row[1]), str(row[2]), str(row[3]), str(row[4]))
        self.__oauth_actors[actor] = account_id
        return actor

    async def _require_oauth_profile(self, account_id: str, tx: Transaction) -> None:
        cursor = await tx.execute(
            "SELECT username FROM user_profiles WHERE account_id=%s", (account_id,)
        )
        row = await cursor.fetchone()
        if row is None or (self.demo_mode and row[0] != "demo"):
            raise ActorError()

    def _trust(self, row: _SessionRow, digest: str) -> SessionInfo:
        actor = Actor(row.account_id, row.username, row.email, row.avatar_id, row.artwork_id)
        self.__actors[actor] = digest
        device = (
            SessionDevice(str(row.device_id), row.device_name, row.device_type)
            if row.device_id is not None
            else None
        )
        return SessionInfo(actor, iso_timestamp(row.expires_at), device)

    async def _row(self, digest: str, tx: Transaction) -> _SessionRow | None:
        async with tx.cursor(row_factory=class_row(_SessionRow)) as cursor:
            await cursor.execute(
                "SELECT p.account_id, p.username, p.email, p.avatar_id, p.artwork_id, "
                "s.expires_at, s.created_at, s.device_id, s.device_name, s.device_type, "
                "s.last_seen_at "
                "FROM auth_sessions s JOIN user_profiles p ON p.account_id=s.account_id "
                "WHERE s.token_hash=%s AND s.expires_at>%s LIMIT 1",
                (digest, self.now()),
            )
            row = await cursor.fetchone()
        return row if row and (not self.demo_mode or row.username == "demo") else None

    async def _read(self, digest: str, tx: Transaction) -> SessionInfo | None:
        row = await self._row(digest, tx)
        return self._trust(row, digest) if row else None

    async def _renew_device(self, digest: str, row: _SessionRow) -> _SessionRow:
        """Throttled sliding renewal in its own short write, outside read-only inspection.

        At most one write per renewal interval; a concurrently locked row is skipped, and
        the migration keeps these column-only updates from notifying SavedState streams.
        """
        if row.device_id is None or row.last_seen_at is None:
            return row
        now = self.now()
        expires = device_renewal(row.created_at, row.last_seen_at, now)
        if expires is None:
            return row
        try:
            renewed = await self._write_renewal(digest, expires, now)
        except PsycopgError as cause:
            # Best effort: the session is still valid; the next request retries renewal.
            logger.warning(
                "Device session renewal failed: %s (SQLSTATE %s)",
                type(cause).__name__,
                cause.sqlstate,
            )
            return row
        if not renewed:
            return row
        return replace(row, expires_at=expires, last_seen_at=now)

    async def _write_renewal(self, digest: str, expires: datetime, now: datetime) -> bool:
        async with transaction(self._pool) as tx:
            cursor = await tx.execute(
                "UPDATE auth_sessions SET expires_at=%s,last_seen_at=%s WHERE token_hash=("
                "SELECT token_hash FROM auth_sessions WHERE token_hash=%s "
                "AND device_id IS NOT NULL AND expires_at>%s AND last_seen_at<=%s "
                "FOR NO KEY UPDATE SKIP LOCKED) RETURNING expires_at",
                (expires, now, digest, now, now - DEVICE_RENEWAL_INTERVAL),
            )
            return await cursor.fetchone() is not None

    async def _inspect(self, digest: str, tx: Transaction | None = None) -> SessionInfo | None:
        if tx is not None:
            return await self._read(digest, tx)
        async with transaction(self._pool, read_only=True) as connection:
            return await self._read(digest, connection)

    async def inspect_session(self, token: str | None) -> SessionInfo | None:
        """Credential entry point; device sessions renew here at most once per interval."""
        if token is None or not valid_session_token(token):
            return None
        digest = hash_session_token(token)
        async with transaction(self._pool, read_only=True) as connection:
            row = await self._row(digest, connection)
        if row is None:
            return None
        return self._trust(await self._renew_device(digest, row), digest)

    async def validate_session(self, token: str | None) -> Actor | None:
        session = await self.inspect_session(token)
        return session.user if session else None

    def _digest(self, actor: Actor) -> str:
        # Avoid dataclass equality, copied attributes, and foreign issuer authority.
        if not isinstance(actor, Actor) or (digest := self.__actors.get(actor)) is None:
            raise ActorError()
        return digest

    async def actor_session(self, actor: Actor) -> SessionInfo:
        session = await self._inspect(self._digest(actor))
        # Node actorSession checks expiry again after the database read has returned.
        if session is None or datetime.fromisoformat(session.expires_at) <= self.now():
            raise ActorError()
        return session

    async def require_actor(self, actor: Actor, tx: Transaction | None = None) -> Actor:
        if isinstance(actor, Actor):
            account_id = self.__oauth_actors.get(actor)
            if account_id is not None:
                if tx is not None:
                    await self._require_oauth_profile(account_id, tx)
                else:
                    async with transaction(self._pool, read_only=True) as connection:
                        await self._require_oauth_profile(account_id, connection)
                return actor
        session = await self._inspect(self._digest(actor), tx)
        if session is None:
            raise ActorError()
        return session.user

    async def require_actor_for_write(self, actor: Actor, tx: Transaction) -> Actor:
        """Owning Profile lock must precede this session fence. Inventory uses require_actor."""
        digest = self._digest(actor)
        cursor = await tx.execute(
            "SELECT expires_at FROM auth_sessions WHERE token_hash=%s FOR SHARE", (digest,)
        )
        row = await cursor.fetchone()
        if not row or not isinstance(row[0], datetime):
            raise ActorError()
        expiry = row[0].replace(microsecond=row[0].microsecond // 1000 * 1000)
        if expiry <= self.now():
            raise ActorError()
        return await self.require_actor(actor, tx)


def create_session_auth(pool: ConnectionPool) -> SessionAuth:
    return SessionAuth(pool)


SESSION_LIFETIME_SECONDS = 60 * 60 * 24 * 30


@dataclass(frozen=True, slots=True)
class TokenSession:
    token: str
    expires_at: str

    def to_dto(self) -> dict[str, str]:
        return {"token": self.token, "expiresAt": self.expires_at}


@dataclass(frozen=True, slots=True)
class Authenticated:
    user: Actor
    session: TokenSession

    def to_dto(self) -> dict[str, object]:
        return {"user": self.user.to_dto(), **self.session.to_dto()}


class LocalAuth(SessionAuth):
    def __init__(
        self,
        pool: ConnectionPool,
        passwords: PasswordVerifier,
        demo_mode: bool = False,
        registration_enabled: bool = True,
        demo_login_enabled: bool = False,
        clock: Callable[[], datetime] = _now,
    ):
        from .qr import QrAuth

        super().__init__(pool, demo_mode, clock)
        self.passwords = passwords
        self.registration_enabled = registration_enabled
        self.demo_login_enabled = demo_login_enabled
        self._demo_hash_check = asyncio.Lock()
        self._demo_verification: tuple[str, asyncio.Task[bool]] | None = None
        self._attempts = AttemptLimiter(20)
        self.qr = QrAuth(pool, self)
        self.devices = DeviceSessions(pool, self)

    @property
    def registration_open(self) -> bool:
        """Self-service registration; Demo mode and the operator switch both close it."""
        return self.registration_enabled and not self.demo_mode

    def _shared_demo(self, username: str | None) -> bool:
        """The shared `demo` account in Demo mode or behind the operator switch."""
        return username == "demo" and (self.demo_mode or self.demo_login_enabled)

    async def password_change_locked(self, actor: Actor) -> bool:
        """Visitors share the `demo` password; changing it would lock the others out.

        Checks the stored credential rather than the username alone, so an ordinary account named
        `demo` keeps working while the shared `demo`/`demo` account stays locked even after
        `DEMO_LOGIN_ENABLED` is switched off.
        """
        return await self.is_shared_demo_account(actor.account_id, actor.username)

    async def is_shared_demo_account(
        self, account_id: str, username: str, tx: Transaction | None = None
    ) -> bool:
        if self.demo_mode:
            return True
        if username != "demo":
            return False
        if tx is None:
            async with transaction(self._pool, read_only=True) as connection:
                encoded = await self._credential_hash(connection, account_id)
        else:
            encoded = await self._credential_hash(tx, account_id)
        if encoded is None:
            return False
        # Keep one derivation in flight, even if the requesting client disconnects.
        # Classification has its own admission and reads the current hash on every check.
        async with self._demo_hash_check:
            cached = self._demo_verification
            if cached is None or cached[0] != encoded:
                if cached is not None and not cached[1].done():
                    await asyncio.shield(cached[1])
                check = asyncio.create_task(
                    asyncio.to_thread(verify_password_hash, "demo", encoded)
                )
                cached = self._demo_verification = (encoded, check)
        return await asyncio.shield(cached[1])

    @staticmethod
    async def _credential_hash(tx: Transaction, account_id: str) -> str | None:
        cursor = await tx.execute(
            "SELECT password_hash FROM local_credentials WHERE account_id=%s", (account_id,)
        )
        row = await cursor.fetchone()
        return str(row[0]) if row else None

    async def is_read_only_demo_session(self, token: str) -> bool:
        """Check a presented session without updating its device metadata."""
        if not valid_session_token(token):
            return False
        session = await self._inspect(hash_session_token(token))
        return session is not None and await self.password_change_locked(session.user)

    async def _renew_device(self, digest: str, row: _SessionRow) -> _SessionRow:
        if row.device_id is not None and await self.is_shared_demo_account(
            row.account_id, row.username
        ):
            return row
        return await super()._renew_device(digest, row)

    def take_auth_attempt(self, address: str) -> None:
        self._attempts.take(address)

    async def _issue(
        self,
        account_id: str,
        expected_hash: str,
        tx: Transaction,
        device: DeviceMetadata | None = None,
    ) -> TokenSession | None:
        profile = await tx.execute(
            "SELECT account_id,username FROM user_profiles WHERE account_id=%s FOR UPDATE",
            (account_id,),
        )
        owner = await profile.fetchone()
        if not owner or (self.demo_mode and owner[1] != "demo"):
            return None
        current = await tx.execute(
            "SELECT password_hash FROM local_credentials WHERE account_id=%s", (account_id,)
        )
        credential = await current.fetchone()
        if not credential or credential[0] != expected_hash:
            return None
        token = secrets.token_urlsafe(32)
        now = self.now()
        if device is None:
            expires = now + timedelta(seconds=SESSION_LIFETIME_SECONDS)
            await tx.execute(
                "INSERT INTO auth_sessions(token_hash,account_id,expires_at) VALUES (%s,%s,%s)",
                (hash_session_token(token), account_id, expires),
            )
        else:
            expires = device_expiry(now, now)
            await tx.execute(
                "INSERT INTO auth_sessions(token_hash,account_id,expires_at,created_at,"
                "device_id,device_name,device_type,last_seen_at) "
                "VALUES (%s,%s,%s,%s,%s,%s,%s,%s)",
                (
                    hash_session_token(token),
                    account_id,
                    expires,
                    now,
                    uuid4(),
                    device.name,
                    device.type,
                    now,
                ),
            )
        return TokenSession(token, iso_timestamp(expires))

    async def create_session(
        self,
        account_id: str,
        expected_password_hash: str,
        tx: Transaction | None = None,
        device: DeviceMetadata | None = None,
    ) -> TokenSession | None:
        if tx is not None:
            return await self._issue(account_id, expected_password_hash, tx, device)
        async with transaction(self._pool) as connection:
            return await self._issue(account_id, expected_password_hash, connection, device)

    async def revoke_session(self, token: str | None) -> None:
        if token:
            async with transaction(self._pool) as tx:
                await tx.execute(
                    "DELETE FROM auth_sessions WHERE token_hash=%s", (hash_session_token(token),)
                )

    async def authenticate(
        self,
        mode: Literal["login", "register"],
        username_input: object,
        password: object,
        preferences: Mapping[str, object] | None = None,
    ) -> Authenticated | None:
        artwork = (preferences or {}).get("artworkId", "grove")
        if mode == "register" and (not self.registration_open or artwork not in ARTWORK_IDS):
            return None
        username = normalize_username(username_input)
        if self.demo_mode and (username != "demo" or password != "demo"):
            return None
        if (
            not username
            or not isinstance(password, str)
            or (
                not valid_password(password)
                # Only the shared demo/demo login skips the length rule; scrypt still verifies it.
                and not (mode == "login" and self._shared_demo(username) and password == "demo")
            )
        ):
            return None
        encoded: str | None
        if mode == "register":
            encoded = await self.passwords.hash(password)
            account_id = str(uuid4())
            try:
                async with transaction(self._pool) as tx:
                    await tx.execute(
                        "INSERT INTO user_profiles(account_id,username,artwork_id) "
                        "VALUES (%s,%s,%s)",
                        (account_id, username, artwork),
                    )
                    await tx.execute(
                        "INSERT INTO local_credentials(account_id,username,password_hash) "
                        "VALUES (%s,%s,%s)",
                        (account_id, username, encoded),
                    )
                    session = await self._issue(account_id, encoded, tx)
                    assert session is not None
                    info = await self._read(hash_session_token(session.token), tx)
                    assert info is not None
                    return Authenticated(info.user, session)
            except UniqueViolation:
                return None
        async with transaction(self._pool, read_only=True) as tx:
            cursor = await tx.execute(
                "SELECT account_id,password_hash FROM local_credentials WHERE username=%s LIMIT 1",
                (username,),
            )
            credential = await cursor.fetchone()
        encoded = str(credential[1]) if credential else None
        if not await self.passwords.verify(password, encoded) or not credential or encoded is None:
            return None
        async with transaction(self._pool) as tx:
            session = await self._issue(str(credential[0]), encoded, tx)
            if session is None:
                return None
            info = await self._read(hash_session_token(session.token), tx)
            return Authenticated(info.user, session) if info else None

    async def change_password(
        self, actor: Actor, current_password: str, new_password: str
    ) -> TokenSession | None:
        user = await self.require_actor(actor)
        if (
            self.demo_mode
            or (user.username == "demo" and current_password == "demo")
            or not current_password
            or utf16_length(current_password) > 128
            or not valid_password(new_password)
        ):
            return None
        async with transaction(self._pool, read_only=True) as tx:
            cursor = await tx.execute(
                "SELECT password_hash FROM local_credentials WHERE account_id=%s",
                (user.account_id,),
            )
            row = await cursor.fetchone()
        encoded = str(row[0]) if row else None
        if not await self.passwords.verify(current_password, encoded) or encoded is None:
            return None
        replacement = await self.passwords.hash(new_password)
        async with transaction(self._pool) as tx:
            profile = await tx.execute(
                "SELECT account_id FROM user_profiles WHERE account_id=%s FOR UPDATE",
                (user.account_id,),
            )
            if not await profile.fetchone():
                return None
            await self.require_actor(actor, tx)
            current = await tx.execute(
                "SELECT password_hash FROM local_credentials WHERE account_id=%s",
                (user.account_id,),
            )
            credential = await current.fetchone()
            if not credential or credential[0] != encoded:
                return None
            await tx.execute(
                "UPDATE local_credentials SET password_hash=%s,updated_at=%s WHERE account_id=%s",
                (replacement, _now(), user.account_id),
            )
            await tx.execute("DELETE FROM auth_sessions WHERE account_id=%s", (user.account_id,))
            session = await self._issue(user.account_id, replacement, tx)
            if session is None:
                raise RuntimeError("Unable to issue the replacement session")
            return session


def normalize_username(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    username = js_trim(value).lower()
    return username if re.fullmatch(r"[a-z0-9][a-z0-9_-]{2,31}", username) else None


def create_local_auth(
    pool: ConnectionPool,
    passwords: PasswordVerifier,
    demo_mode: bool = False,
    registration_enabled: bool = True,
    demo_login_enabled: bool = False,
) -> LocalAuth:
    return LocalAuth(
        pool,
        passwords,
        demo_mode,
        registration_enabled=registration_enabled,
        demo_login_enabled=demo_login_enabled,
    )

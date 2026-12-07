import { randomBytes, createHash } from 'crypto'
import db from './db.js'

// Invite codes are random, single-use and valid for a week. Only their hash is stored, so the database
// alone can't be used to register.
const DAYS = 7
const hash = code => createHash('sha256').update(String(code)).digest('hex')

export function createInvite(createdBy, note) {
  const code = randomBytes(16).toString('base64url')
  const r = db.prepare(`
    INSERT INTO invites (code_hash, note, created_by, created_at, expires_at)
    VALUES (?, ?, ?, datetime('now'), datetime('now', '+${DAYS} days'))
  `).run(hash(code), note || null, createdBy)
  return { id: Number(r.lastInsertRowid), code }
}

export const findInvite = code =>
  typeof code === 'string' && code.length >= 16
    // used_at, not used_by: deleting the user who registered with it must not make the code valid again.
    ? db.prepare("SELECT * FROM invites WHERE code_hash = ? AND used_at IS NULL AND expires_at > datetime('now')").get(hash(code))
    : null

// Everyone can invite a few people: DEFAULT_INVITES in total, counting links that were used or are still
// open (a withdrawn or expired one gives its place back). With all used they can ask for more; an admin then
// sets their limit (users.invite_limit, -1 for none). Admins have no limit.
export const DEFAULT_INVITES = 5

const ASKED = "SELECT 1 FROM user_settings WHERE user_id = ? AND key = 'moreInvites'"

export const invitesUsed = uid => db.prepare(`
  SELECT COUNT(*) AS n FROM invites WHERE created_by = ? AND (used_at IS NOT NULL OR expires_at > datetime('now'))
`).get(uid).n

// limit: null when there is none. A request for more is dropped once they have invites again (a link was
// withdrawn or expired, or the limit went up), so it doesn't keep waiting for an admin.
export function inviteQuota(uid) {
  const u = db.prepare('SELECT is_admin, invite_limit FROM users WHERE id = ?').get(uid)
  const limit = u.is_admin || u.invite_limit === -1 ? null : u.invite_limit ?? DEFAULT_INVITES
  const used = invitesUsed(uid)
  let asked = !!db.prepare(ASKED).get(uid)
  if (asked && (limit === null || used < limit)) {
    clearInviteAsk(uid)
    asked = false
  }
  return { used, limit, asked }
}

// The same for everyone who asked, before admins look at the requests.
export function dropAnsweredAsks() {
  for (const { user_id } of db.prepare("SELECT user_id FROM user_settings WHERE key = 'moreInvites'").all()) inviteQuota(user_id)
}

export const askMoreInvites = uid =>
  db.prepare("INSERT OR IGNORE INTO user_settings (user_id, key, value) VALUES (?, 'moreInvites', datetime('now'))").run(uid)

export const clearInviteAsk = uid => db.prepare("DELETE FROM user_settings WHERE user_id = ? AND key = 'moreInvites'").run(uid)

// limit: a number, or null for no limit. Answers their request, if any.
export function setInviteLimit(uid, limit) {
  db.prepare('UPDATE users SET invite_limit = ? WHERE id = ?').run(limit === null ? -1 : limit, uid)
  clearInviteAsk(uid)
}

// Open invites, plus the ones used or expired in the last month for reference. createdBy: only that
// person's (null for all, with who made each).
export const listInvites = (createdBy = null) => db.prepare(`
  SELECT i.id, i.note, i.created_at, i.expires_at, i.used_at, u.username AS used_by, c.username AS created_by,
    (i.used_at IS NULL AND i.expires_at > datetime('now')) AS open
  FROM invites i LEFT JOIN users u ON u.id = i.used_by LEFT JOIN users c ON c.id = i.created_by
  WHERE ($by IS NULL OR i.created_by = $by)
    AND (i.created_at > datetime('now', '-30 days') OR (i.used_at IS NULL AND i.expires_at > datetime('now')))
  ORDER BY i.created_at DESC
`).all({ by: createdBy })

export const inviteNote = body => String(body?.note || '').trim().slice(0, 100)

// Admins can also have one lasting invite link (user_settings 'inviteLink'), for inviting people without making
// a link each time: it works for anyone who has it, as often as it's used, until it's renewed or turned off.
// Kept in plain text like the friend link, so it can be shown again. Whoever registers through it becomes the
// admin's friend, and it's recorded as a used invite ("Invite link"), so it shows who invited them.
const LINK = "SELECT value FROM user_settings WHERE user_id = ? AND key = 'inviteLink'"
export const inviteLinkOf = uid => db.prepare(LINK).get(uid)?.value ?? null

export function newInviteLink(uid) {
  const token = randomBytes(16).toString('base64url')
  db.prepare("INSERT INTO user_settings (user_id, key, value) VALUES (?, 'inviteLink', ?) ON CONFLICT (user_id, key) DO UPDATE SET value = excluded.value")
    .run(uid, token)
  return token
}

export const dropInviteLink = uid => db.prepare("DELETE FROM user_settings WHERE user_id = ? AND key = 'inviteLink'").run(uid)

// The admin whose lasting link this is, or null (also once they're no longer an admin, or suspended).
export const inviteLinkOwner = code =>
  typeof code === 'string' && code.length >= 16
    ? db.prepare(`
        SELECT u.id FROM user_settings s JOIN users u ON u.id = s.user_id
        WHERE s.key = 'inviteLink' AND s.value = ? AND u.is_admin = 1 AND u.suspended_at IS NULL
      `).get(code)?.id ?? null
    : null

export const recordLinkInvite = (owner, uid) => db.prepare(`
  INSERT INTO invites (code_hash, note, created_by, created_at, expires_at, used_by, used_at)
  VALUES (?, 'Invite link', ?, datetime('now'), datetime('now'), ?, datetime('now'))
`).run(hash(randomBytes(16).toString('base64url')), owner, uid)

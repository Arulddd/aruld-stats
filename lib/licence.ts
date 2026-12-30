// Access keys. Each one is signed with Aruld's private key, which is made on his PC and never leaves it.
// This code can check a key is genuine, but can't make one.
import { createPrivateKey, createPublicKey, generateKeyPairSync, randomInt, randomUUID, sign, verify } from 'node:crypto'
import { adminKey, all, readPrivate, settings, updateSettings, writePrivate } from './store'
import { findKey, publishKey, withdrawKey } from './checkin'
import revoked from './revoked.json'

/** Aruld's public code. Safe to publish: it checks keys but can't make them. */
export const PUBLIC_CODE: string = 'MCowBQYDK2VwAyEAMlr7otz34Jc4zjSXcogBo5OoF8hDD1I17Jwcloobe3w='
/** While this is false, people can enter keys but nobody is limited to the free maps. */
export const LIMIT_ON: boolean = true
export const FREE_MAPS = 5
/** Where the Buy button goes. Empty hides it. */
export const BUY_URL: string = 'https://statfiend.aruld.workers.dev/#buy'

type Info = { id: string; name: string; made: string }
export function checkKey(raw: string, code = PUBLIC_CODE): Info {
  const m = /^FIEND-([\w-]+)\.([\w-]+)$/.exec(raw.replace(/\s+/g, ''))
  if (!m) throw new TypeError('That doesn’t look like an access key. Copy the whole key and paste it again.')
  let info: Info | null = null
  try {
    const body = Buffer.from(m[1], 'base64url')
    if (verify(null, body, createPublicKey({ key: Buffer.from(code, 'base64'), format: 'der', type: 'spki' }), Buffer.from(m[2], 'base64url'))) info = JSON.parse(body.toString('utf8'))
  } catch {}
  if (!info) throw new TypeError('That key isn’t valid. Check it was copied exactly.')
  if ((revoked as string[]).includes(info.id)) throw new TypeError('That key has been switched off. Contact Aruld.')
  return info
}

export type Licence = { on: boolean; limited: boolean; licensed: boolean; name: string | null; used: number; limit: number; buy: string; problem?: string }
export async function licence(): Promise<Licence> {
  const base = { on: PUBLIC_CODE !== '', limited: LIMIT_ON, limit: FREE_MAPS, buy: BUY_URL }
  if (!base.on) return { ...base, licensed: true, name: null, used: 0 }
  const s = await settings()
  // Counted as maps are added, so deleting one doesn't give it back.
  const used = Math.max(s.trial ?? 0, (await all()).length)
  if ((await signing())?.code === PUBLIC_CODE) return { ...base, licensed: true, name: 'Aruld', used }
  if (!s.licence) return { ...base, licensed: false, name: null, used }
  try { return { ...base, licensed: true, name: checkKey(s.licence).name, used } }
  catch (e) { return { ...base, licensed: false, name: null, used, problem: (e as Error).message } }
}
export async function useKey(raw: unknown) {
  let key = String(raw ?? '').replace(/\s+/g, '')
  // A short key only points to the full one. The full one is what proves it's genuine, so it's still checked here.
  if (!/^FIEND-/.test(key)) {
    const code = key.toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (code.length !== 12) throw new TypeError('That doesn’t look like an access key. It should look like XXXX-XXXX-XXXX.')
    key = await findKey(code)
  }
  checkKey(key)
  await updateSettings({ licence: key })
}
/** Called before a new map is saved. */
export async function needsRoom() {
  const l = await licence()
  if (l.limited && !l.licensed && l.used >= l.limit) throw new TypeError(`You’ve used your ${l.limit} free maps. Enter an access key to add more.`)
}
export async function countMap() {
  const l = await licence()
  if (l.on && l.limited && !l.licensed) await updateSettings({ trial: Math.max(l.used, ((await settings()).trial ?? 0) + 1) })
}

// Making keys. Only on Aruld's PC.
type Signing = { secret: string; code: string }
export type Made = Info & { key: string; email: string; short?: string }
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ' // no 0, O, 1, I or L, which are easy to mix up
const signing = async (): Promise<Signing | null> => {
  const s = await readPrivate<Signing>('signing.json')
  if (!s) return null
  // The code always comes from the secret itself, so pasting the public code into the file isn't enough.
  try { return { secret: s.secret, code: createPublicKey(createPrivateKey({ key: Buffer.from(s.secret, 'base64'), format: 'der', type: 'pkcs8' })).export({ format: 'der', type: 'spki' }).toString('base64') } }
  catch { throw new Error('signing.json is damaged. Put your backup copy back before making more keys.') }
}
const mine = async () => { const k = await adminKey(); if (!k) throw new TypeError('Unlock Admin first.'); return k }
export async function keyDesk() {
  await mine()
  const s = await signing()
  return { code: s?.code ?? null, live: !!s && s.code === PUBLIC_CODE, limited: LIMIT_ON, other: PUBLIC_CODE !== '' && s?.code !== PUBLIC_CODE, keys: (await readPrivate<Made[]>('keys.json')) ?? [] }
}
export async function setUpKeys() {
  await mine()
  // Never replaced once made: every key already sent depends on it.
  if (await signing()) return
  const secret = generateKeyPairSync('ed25519').privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64')
  await writePrivate('signing.json', { secret })
}
let queue: Promise<unknown> = Promise.resolve()
export function makeKey(name: unknown, email: unknown): Promise<Made> {
  const job = queue.then(async () => {
    const admin = await mine(), s = await signing(), who = String(name ?? '').trim().slice(0, 40)
    if (!s) throw new TypeError('Set up access keys first.')
    if (!who) throw new TypeError('Enter who the key is for.')
    const info: Info = { id: randomUUID().slice(0, 8), name: who, made: new Date().toISOString().slice(0, 10) }, body = Buffer.from(JSON.stringify(info))
    const key = `FIEND-${body.toString('base64url')}.${sign(null, body, createPrivateKey({ key: Buffer.from(s.secret, 'base64'), format: 'der', type: 'pkcs8' })).toString('base64url')}`
    checkKey(key, s.code)
    const code = Array.from({ length: 12 }, () => LETTERS[randomInt(LETTERS.length)]).join('')
    await publishKey(admin, { code, key, ...info })
    const made = { ...info, key, short: code.replace(/(.{4})(?=.)/g, '$1-'), email: String(email ?? '').trim().slice(0, 120) }
    await writePrivate('keys.json', [made, ...((await readPrivate<Made[]>('keys.json')) ?? [])])
    return made
  })
  queue = job.catch(() => {})
  return job
}
/** Takes a key off the list, and stops its short key being used again. Anyone already unlocked stays unlocked. */
export function removeKey(id: unknown) {
  const job = queue.then(async () => {
    const admin = await mine(), list = (await readPrivate<Made[]>('keys.json')) ?? [], k = list.find(x => x.id === id)
    if (!k) return
    if (k.short) await withdrawKey(admin, k.id)
    await writePrivate('keys.json', list.filter(x => x !== k))
  })
  queue = job.catch(() => {})
  return job
}

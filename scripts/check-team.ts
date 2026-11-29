// Self-check for the leadership team schema (the admin PUT trust boundary).
// Run: npx tsx scripts/check-team.ts
import assert from 'node:assert/strict'
import { DEFAULT_TEAM, teamSchema } from '../src/lib/team'

const ok = (v: unknown) => teamSchema.safeParse(v).success
const withPhoto = (photo: string) => [{ ...DEFAULT_TEAM[0], photo }]

assert.ok(ok(DEFAULT_TEAM), 'defaults must validate')
assert.ok(ok(withPhoto('data:image/jpeg;base64,/9j/4AAQSkZJRg==')), 'uploaded jpeg data URL')
assert.ok(ok(withPhoto('https://cdn.example.com/a.jpg')), 'https URL')
assert.ok(ok(withPhoto('/team/mayank.jpg')), 'public path')

assert.ok(!ok(withPhoto('javascript:alert(1)')), 'rejects javascript: URL')
assert.ok(!ok(withPhoto('//evil.example/a.jpg')), 'rejects protocol-relative URL')
assert.ok(!ok(withPhoto('http://insecure.example/a.jpg')), 'rejects plain http')
assert.ok(!ok(withPhoto('data:image/svg+xml;base64,PHN2Zz4=')), 'rejects svg data URL')
assert.ok(!ok([DEFAULT_TEAM[0], DEFAULT_TEAM[0]]), 'rejects duplicate ids')
assert.ok(!ok([{ ...DEFAULT_TEAM[0], name: '   ' }]), 'rejects blank name')
assert.ok(!ok([{ ...DEFAULT_TEAM[0], age: 22.5 }]), 'rejects fractional age')
assert.ok(!ok([{ ...DEFAULT_TEAM[0], id: '../x' }]), 'rejects unsafe id')
assert.ok(!ok([]), 'rejects empty team')

console.log('check-team: all assertions passed')

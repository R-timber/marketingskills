#!/usr/bin/env node

'use strict'

const { mkdir, writeFile } = require('fs/promises')
const { join } = require('path')

const API_BASE = 'https://api.github.com'
const RAW_BASE = 'https://raw.githubusercontent.com'

const args = process.argv.slice(2)

if (args.length === 0 || args[0] === '--help' || args[0] === '-h') {
  console.log('Usage: npx add-skill <owner/repo>')
  console.log('')
  console.log('Installs AI agent skills from a GitHub repository into .agents/skills/')
  console.log('')
  console.log('Examples:')
  console.log('  npx add-skill coreyhaines31/marketingskills')
  console.log('  npx add-skill myorg/myskills')
  process.exit(args.length === 0 ? 1 : 0)
}

const repo = args[0]
const parts = repo.split('/')
if (parts.length !== 2 || !parts[0] || !parts[1]) {
  console.error('Error: repo must be in the format <owner/repo>')
  console.error('Example: npx add-skill coreyhaines31/marketingskills')
  process.exit(1)
}

const [owner, repoName] = parts

async function fetchJSON(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'add-skill-cli/1.0' } })
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`)
  return res.json()
}

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'add-skill-cli/1.0' } })
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`)
  return res.text()
}

async function detectDefaultBranch() {
  try {
    const info = await fetchJSON(`${API_BASE}/repos/${owner}/${repoName}`)
    return info.default_branch || 'main'
  } catch {
    return 'main'
  }
}

async function main() {
  console.log(`Fetching skills from ${owner}/${repoName}...`)

  // Detect default branch
  const branch = await detectDefaultBranch()

  // List skills directory
  let skillDirs
  try {
    const contents = await fetchJSON(
      `${API_BASE}/repos/${owner}/${repoName}/contents/skills?ref=${branch}`
    )
    skillDirs = contents.filter(item => item.type === 'dir')
  } catch (err) {
    console.error(`Failed to read skills directory: ${err.message}`)
    console.error(`Make sure ${owner}/${repoName} has a skills/ directory with Agent Skills.`)
    process.exit(1)
  }

  if (skillDirs.length === 0) {
    console.log('No skills found in this repository.')
    process.exit(0)
  }

  console.log(`Found ${skillDirs.length} skill${skillDirs.length !== 1 ? 's' : ''}. Installing to .agents/skills/...\n`)

  const installBase = join(process.cwd(), '.agents', 'skills')
  let installed = 0
  let failed = 0

  for (const dir of skillDirs) {
    const skillName = dir.name
    const rawUrl = `${RAW_BASE}/${owner}/${repoName}/${branch}/skills/${skillName}/SKILL.md`

    try {
      const content = await fetchText(rawUrl)
      const skillDir = join(installBase, skillName)
      await mkdir(skillDir, { recursive: true })
      await writeFile(join(skillDir, 'SKILL.md'), content, 'utf8')
      console.log(`  + ${skillName}`)
      installed++
    } catch (err) {
      console.error(`  x ${skillName}: ${err.message}`)
      failed++
    }
  }

  console.log(`\nDone. Installed ${installed} skill${installed !== 1 ? 's' : ''} to .agents/skills/`)

  if (failed > 0) {
    console.error(`${failed} skill${failed !== 1 ? 's' : ''} failed to install.`)
    process.exit(1)
  }
}

main().catch(err => {
  console.error(`Unexpected error: ${err.message}`)
  process.exit(1)
})

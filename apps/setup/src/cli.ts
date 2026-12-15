import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import { STEP_IDS, isStepId, type StepId } from './lib/state.ts'
import { StepError } from './lib/validators.ts'
import { MAP_SECRET_ENV } from './lib/maps.ts'
import { assertAnswersHaveNoSecrets, connectHost, saveAdmin, saveBrand, saveMaps, skip, type BrandInput, type WizardIo } from './lib/wizard.ts'
import { listen, setupPackageRoot } from './server.ts'

interface AnswersFile {
  skip?: string[]
  signIn?: { google?: boolean; emailMagicLink?: boolean; apple?: boolean }
  admin?: { email?: string }
  brand?: BrandInput
  host?: { provider?: string }
  maps?: { tiles?: string; routing?: string; search?: string }
}

const setupRoot = setupPackageRoot()
const repoRoot = process.env.SETUP_REPO_ROOT ? resolve(process.env.SETUP_REPO_ROOT) : resolve(setupRoot, '..', '..')

function help(): void {
  console.log(`Open Rideshare setup

  npm run setup              local web wizard at http://127.0.0.1:4179/
  npm run setup -- --cli     questions in this terminal
  npm run setup -- --cli --answers answers.json

Secrets belong in the environment or the gitignored .env file, not in the answers file.
Every step can be skipped. Run the command again to resume.
`)
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  if (args.includes('--help') || args.includes('-h')) {
    help()
    return
  }
  if (args.includes('--cli')) {
    await runCli(args)
    return
  }
  const portFlag = args.indexOf('--port')
  const port = portFlag >= 0 ? Number(args[portFlag + 1]) : 4179
  await listen({
    repoRoot,
    setupRoot,
    port: Number.isFinite(port) ? port : 4179,
    openBrowser: !args.includes('--no-open'),
  })
}

async function runCli(args: string[]): Promise<void> {
  const io: WizardIo = { root: repoRoot }
  const answersFlag = args.indexOf('--answers')
  if (answersFlag >= 0) {
    const file = args[answersFlag + 1]
    if (!file) throw new StepError('Pass the path to an answers file.', 'answers')
    const text = readFileSync(file, 'utf8')
    assertAnswersHaveNoSecrets(text)
    const answers = JSON.parse(text) as AnswersFile
    const skipIds = (answers.skip ?? []).filter((step): step is StepId => isStepId(step))
    if (answers.admin?.email && !skipIds.includes('admin')) {
      const password = process.env.SETUP_ADMIN_PASSWORD ?? ''
      saveAdmin(io, {
        email: answers.admin.email,
        password,
        confirm: password,
        signIn: {
          google: answers.signIn?.google ?? true,
          emailMagicLink: answers.signIn?.emailMagicLink ?? true,
          apple: answers.signIn?.apple ?? false,
        },
      })
      console.log('Saved the admin email. The authenticator finishes in the web wizard after Supabase is connected.')
    }
    if (answers.host?.provider === 'github-pages' && !skipIds.includes('connect')) {
      await connectHost(io, { provider: 'github-pages' })
      console.log('GitHub Pages selected. Publish runs scripts/deploy-static.ts. No store upload.')
    }
    if (answers.brand && !skipIds.includes('brand')) saveBrand(io, answers.brand)
    if (answers.maps?.tiles && answers.maps.routing && answers.maps.search && !skipIds.includes('maps')) {
      const keys: Record<string, string> = {}
      for (const name of MAP_SECRET_ENV) {
        const value = process.env[name]
        if (value) keys[name] = value
      }
      saveMaps(io, { tiles: answers.maps.tiles, routing: answers.maps.routing, search: answers.maps.search, keys })
      console.log('Saved map provider ids. API keys were read from the environment, not from the answers file.')
    }
    for (const step of skipIds) skip(io, step)
    console.log('Setup answers applied. Secrets were not read from the answers file.')
    return
  }
  if (!stdin.isTTY) {
    throw new StepError('This terminal is not interactive. Use --answers, or run npm run setup for the web wizard.', 'tty')
  }
  const rl = createInterface({ input: stdin, output: stdout })
  console.log('Setup wizard. Press enter to skip a step. Secrets are read from the environment, not typed here.')
  for (const step of STEP_IDS) {
    const choice = (await rl.question(`${step}: continue, or skip? [continue/skip] `)).trim().toLowerCase()
    if (choice === 'skip') {
      skip(io, step)
      console.log(`Skipped ${step}.`)
    } else console.log(`Finish ${step} in the web wizard, or add it to an answers file. This prompt does not ask for secrets.`)
  }
  rl.close()
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Setup failed.'
  console.error(message)
  process.exitCode = 1
})

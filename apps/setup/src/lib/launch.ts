import { planStaticDeploy, type StaticHost } from '../../../operator/src/deployPlan.ts'
import type { SignInChoices } from './state.ts'

export interface CheckItem {
  id: string
  label: string
  required: boolean
  blocked: boolean
}

export function storeChecklist(signIn: SignInChoices): CheckItem[] {
  const appleBlocked = signIn.google && !signIn.apple
  return [
    { id: 'apple-fee', label: 'Apple Developer Program is $99 a year, on the operator’s own Apple account.', required: true, blocked: false },
    { id: 'play-fee', label: 'Google Play Console is $25 once, on the operator’s own Google account.', required: true, blocked: false },
    { id: 'listing', label: 'Store listing: app name, privacy policy URL, support email, screenshots, and the age-rating form. The operator fills these in the store consoles.', required: true, blocked: false },
    { id: 'data-safety', label: 'Google Play Data safety: location, email, and payments. Answer it from what this deployment actually collects.', required: true, blocked: false },
    {
      id: 'apple-sign-in',
      label: appleBlocked
        ? 'Sign in with Apple is required on iOS because Google sign-in is offered. Turn Apple on in the admin step before submitting.'
        : 'Sign in with Apple is on, or Google sign-in is off, so the iOS social-login rule is not blocking this checklist.',
      required: true,
      blocked: appleBlocked,
    },
    { id: 'reviewer', label: 'The first App Store review and the first Play production review are manual. A reviewer needs a way in. An authenticator makes a shared demo login harder. Plan that before you submit.', required: true, blocked: false },
    { id: 'pipeline', label: 'The GitHub Action builds, signs, and uploads to TestFlight or the Play internal track after you add your own CI secrets. It does not submit the listing.', required: true, blocked: false },
    { id: 'no-upload', label: 'This wizard does not upload to either store.', required: true, blocked: false },
  ]
}

export function deployPlanFor(input: { domain: string; placement: 'subdomain' | 'path'; subdomain: string; path: string; host: StaticHost }) {
  return planStaticDeploy({ ...input, pagesPreview: false })
}

export function deployArgs(): string[] {
  return ['--experimental-strip-types', 'scripts/deploy-static.ts']
}

export function nativeSetupLines(): string[] {
  return [
    'bash scripts/setup-native.sh',
    'bash scripts/native-sync.sh',
    'Those scripts add the Capacitor iOS and Android projects, apply the operator brand, copy the Fastlane files, and sync the local web build.',
    'They do not upload to the App Store or Google Play.',
    'Do not commit a keystore, google-services.json, or .env.',
  ]
}

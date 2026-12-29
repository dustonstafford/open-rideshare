#!/usr/bin/env node
/**
 * Apply operator.config.ts app id, display name, URL scheme, and icons
 * to the Capacitor Android and iOS projects. Does not write secrets.
 */
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const web = resolve(root, 'apps/web')
const configSource = readFileSync(resolve(web, 'operator.config.ts'), 'utf8')

function field(name) {
  const match = configSource.match(new RegExp(`${name}:\\s*'([^']*)'`))
  return match?.[1] ?? ''
}

function nested(block, name) {
  const section = configSource.match(new RegExp(`${block}:\\s*\\{([\\s\\S]*?)\\n  \\}`))
  if (!section) return ''
  const match = section[1].match(new RegExp(`${name}:\\s*'([^']*)'`))
  return match?.[1] ?? ''
}

function xml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

const appName = xml(field('appName') || 'Open Rideshare')
const urlScheme = field('urlScheme') || 'openrideshare'
const androidId = nested('appIds', 'android') || 'app.openrideshare.rider'
const iosId = nested('appIds', 'ios') || androidId
const icon512 = resolve(web, 'public/brand/icon-512.png')

function patch(path, replacer) {
  if (!existsSync(path)) return
  const before = readFileSync(path, 'utf8')
  const after = replacer(before)
  if (after !== before) writeFileSync(path, after)
}

const androidRoot = resolve(web, 'android')
if (existsSync(androidRoot)) {
  patch(resolve(androidRoot, 'app/build.gradle'), (text) =>
    text.replace(/applicationId\s+"[^"]+"/, `applicationId "${androidId}"`),
  )
  patch(resolve(androidRoot, 'app/src/main/res/values/strings.xml'), (text) =>
    text
      .replace(/<string name="app_name">[^<]*<\/string>/, `<string name="app_name">${appName}</string>`)
      .replace(/<string name="title_activity_main">[^<]*<\/string>/, `<string name="title_activity_main">${appName}</string>`)
      .replace(
        /<string name="custom_url_scheme">[^<]*<\/string>/,
        `<string name="custom_url_scheme">${urlScheme}</string>`,
      ),
  )
  const manifestPath = resolve(androidRoot, 'app/src/main/AndroidManifest.xml')
  patch(manifestPath, (text) => {
    let next = text
    const permissions = [
      'android.permission.ACCESS_COARSE_LOCATION',
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_LOCATION',
      'android.permission.POST_NOTIFICATIONS',
    ]
    for (const permission of permissions) {
      if (!next.includes(permission)) {
        next = next.replace(
          '</manifest>',
          `    <uses-permission android:name="${permission}" />\n</manifest>`,
        )
      }
    }
    if (!next.includes(`android:scheme="${urlScheme}"`)) {
      next = next.replace(
        '</activity>',
        `            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="${urlScheme}" />
            </intent-filter>
        </activity>`,
      )
      next = next.replace(
        /<data android:scheme="[^"]+" \/>/,
        `<data android:scheme="${urlScheme}" />`,
      )
    }
    return next
  })
  if (existsSync(icon512)) {
    for (const folder of ['mipmap-mdpi', 'mipmap-hdpi', 'mipmap-xhdpi', 'mipmap-xxhdpi', 'mipmap-xxxhdpi']) {
      const dir = resolve(androidRoot, 'app/src/main/res', folder)
      if (!existsSync(dir)) continue
      copyFileSync(icon512, resolve(dir, 'ic_launcher.png'))
      copyFileSync(icon512, resolve(dir, 'ic_launcher_round.png'))
      if (existsSync(resolve(dir, 'ic_launcher_foreground.png'))) {
        copyFileSync(icon512, resolve(dir, 'ic_launcher_foreground.png'))
      }
    }
  }
}

const iosRoot = resolve(web, 'ios/App')
if (existsSync(iosRoot)) {
  patch(resolve(iosRoot, 'App/Info.plist'), (text) => {
    let next = text
    const setString = (key, value) => {
      const pattern = new RegExp(`<key>${key}</key>\\s*<string>[^<]*</string>`)
      if (pattern.test(next)) next = next.replace(pattern, `<key>${key}</key>\n\t<string>${value}</string>`)
      else next = next.replace('</dict>', `\t<key>${key}</key>\n\t<string>${value}</string>\n</dict>`)
    }
    setString('CFBundleDisplayName', appName)
    setString(
      'NSLocationWhenInUseUsageDescription',
      'Location is used to set pickup, share the live trip until pickup, and measure the ride.',
    )
    setString(
      'NSLocationAlwaysAndWhenInUseUsageDescription',
      'While you are online, location continues in the background so riders can find you. Going offline stops it.',
    )
    if (!next.includes('UIBackgroundModes')) {
      next = next.replace(
        '</dict>',
        '\t<key>UIBackgroundModes</key>\n\t<array>\n\t\t<string>location</string>\n\t\t<string>remote-notification</string>\n\t</array>\n</dict>',
      )
    }
    if (!next.includes(`<string>${urlScheme}</string>`)) {
      next = next.replace(
        '</dict>',
        `\t<key>CFBundleURLTypes</key>\n\t<array>\n\t\t<dict>\n\t\t\t<key>CFBundleURLSchemes</key>\n\t\t\t<array>\n\t\t\t\t<string>${urlScheme}</string>\n\t\t\t</array>\n\t\t</dict>\n\t</array>\n</dict>`,
      )
    }
    return next
  })
  patch(resolve(iosRoot, 'App.xcodeproj/project.pbxproj'), (text) =>
    text.replace(/PRODUCT_BUNDLE_IDENTIFIER = [^;]+;/g, `PRODUCT_BUNDLE_IDENTIFIER = ${iosId};`),
  )
  const iosIcon = resolve(iosRoot, 'App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png')
  if (existsSync(icon512) && existsSync(iosIcon)) {
    const scaled = spawnSync(
      'ffmpeg',
      ['-y', '-i', icon512, '-vf', 'scale=1024:1024', '-frames:v', '1', '-update', '1', iosIcon],
      { stdio: 'ignore' },
    )
    if (scaled.status !== 0) copyFileSync(icon512, iosIcon)
  }
}

console.log(`Applied native brand ${appName} (${androidId} / ${iosId}).`)

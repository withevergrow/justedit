# Install JustEdit for everyone with Chrome or Edge policy

JustEdit is a web app (a progressive web app). Managed Chrome and Edge install web apps silently with the policy
**`WebAppInstallForceList`**. Do not use `ExtensionInstallForcelist`: that policy installs browser extensions, and a web
app is not an extension.

Checked against the vendors' documentation on 18 November 2026 (sources at the end). Policy names and supported fields
change over time; confirm them in your own policy templates before you deploy.

## The value

A JSON list with one object per app. `url` is required. Common optional members:

| Member | Meaning |
|---|---|
| `default_launch_container` | `"window"` (its own app window) or `"tab"` (a browser tab; the default) |
| `create_desktop_shortcut` | `true` adds a desktop shortcut on Windows and Linux (no effect on Mac) |
| `custom_name` | Edge 112 and later: a fixed name for the installed app (check your Chrome templates for support) |
| `fallback_app_name` | A name to use if the manifest cannot be read during install |

Install the whole suite (recommended):

```json
[{"url": "https://justedit.io/", "default_launch_container": "window", "create_desktop_shortcut": true}]
```

Or one studio only (each has its own manifest, `id` and scope; see the app's install notes):

```json
[{"url": "https://justedit.io/studio/?app=design", "default_launch_container": "window"},
 {"url": "https://justedit.io/pdf-studio/?app=pdf", "default_launch_container": "window"}]
```

If you host JustEdit yourself, use your own address. The URL must not redirect to a different origin.

## Google Chrome

- **Admin console (Chrome Enterprise):** Devices > Chrome > Apps & extensions > Users & browsers (Chrome Enterprise Core:
  Chrome browser > Apps & extensions), choose the organisational unit, **Add by URL**, enter the address, set
  **Installation policy** to **Force install**, Save.
- **Windows Group Policy:** Administrative Templates > Google > Google Chrome > **Configure list of force-installed web
  apps**, Enabled, paste the JSON on one line. Use the current Chrome ADMX templates if the setting is missing.
  The setting is stored as the value `WebAppInstallForceList` (REG_SZ, the JSON) under
  `HKLM\SOFTWARE\Policies\Google\Chrome`; `policies/chrome-windows.reg` writes exactly that.
- **Mac:** the key `WebAppInstallForceList` (an array of dictionaries) in the Chrome configuration profile;
  see `policies/mac-WebAppInstallForceList.plist`.
- **Linux:** a JSON file in `/etc/opt/chrome/policies/managed/`; see `policies/chrome-linux-managed.json`.

## Microsoft Edge

- **Group Policy:** Administrative Templates > Microsoft Edge > **Configure list of force-installed Web Apps**
  (MSEdge.admx), Enabled, paste the JSON.
- **Registry:** `HKLM\SOFTWARE\Policies\Microsoft\Edge`, value `WebAppInstallForceList`, type REG_SZ, the JSON;
  see `policies/edge-windows.reg`. Supported on Windows and macOS from Edge 80; not on Android or iOS.
- Apps installed this way install silently and users cannot uninstall them. The separate `WebAppInstallByUserEnabled`
  policy does not affect them.

## Check it

Restart the browser, open `chrome://policy` (or `edge://policy`), choose **Reload policies**, and check that
`WebAppInstallForceList` shows status **OK** with your value. The app appears in `chrome://apps` or `edge://apps`.

## Notes

- Moving the app to another address: update the policy to the new URL. Chrome removes the old install and installs
  the new one; automatic origin migration is blocked for force-installed apps.
- The app keeps working offline after its files are kept on the device. Your proxy only needs to allow the app's own
  host; see `1-domains.md`.

## Sources

- Google, "Automatically install web apps and Isolated Web Apps": https://support.google.com/chrome/a/answer/9367354
- Microsoft, "WebAppInstallForceList" (Edge browser policy): https://learn.microsoft.com/en-us/deployedge/microsoft-edge-browser-policies/webappinstallforcelist
- Chrome Enterprise policy list: https://chromeenterprise.google/policies/#WebAppInstallForceList

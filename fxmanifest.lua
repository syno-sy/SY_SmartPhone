--- FiveM resource manifest. Shared settings and helpers load before the client and server adapters.
fx_version "cerulean"
games {
  "gta5",
  "rdr3"
}

description "SY_SmartPhone - A modern smartphone system for FiveM servers. This resource provides a fully functional smartphone interface with various apps and features, enhancing the roleplay experience for players."
author "SYNO"
version '1.1.0'

lua54 'yes'

ui_page 'web/build/index.html'

shared_scripts {
  '@ox_lib/init.lua',
  'config/Config.lua',
  'config/Phone.lua',
  'config/Apps.lua',
  'config/Social.lua',
  'config/Valet.lua',
  'config/Bank.lua',
  'config/Billing.lua',
  'config/Media.lua',
  'config/Notifications.lua',
  'config/Maintenance.lua',
  'config/Moderation.lua',
  'config/CellTower.lua',
  'shared/**/*'
}

client_scripts {
  'modules/Frameworks/client.lua',
  'modules/exports/client.lua',
  'client/functions.lua',
  'modules/inventory/client.lua',
  'client/sound.lua',
  'client/battery.lua',
  'client/client.lua',
  'client/init.lua',
  'client/signal.lua',
  'client/gameTime.lua',
  'modules/weather/client.lua',
  'client/widgets.lua',
  'client/animation.lua',
  'client/ui/ui.lua',
  'client/apps/music.lua',
  'client/apps/community.lua',
  'modules/housing/client.lua',
  'client/apps/camera.lua',
  'client/apps/framez.lua',
  'client/apps/message.lua',
  'client/apps/bills.lua',
  'client/apps/sparkd.lua',
  'modules/voice/client.lua',
  'client/apps/phone.lua',
  'client/apps/photos.lua',
  'modules/garage/client.lua',
  'client/apps/valet.lua',
  'client/apps/cards.lua',
}

server_scripts {
  '@oxmysql/lib/MySQL.lua',
  'modules/Frameworks/esx/server.lua',
  'modules/Frameworks/qbcore/server.lua',
  'modules/Frameworks/qbox/server.lua',
  'modules/Frameworks/common.lua',
  'modules/garage/server.lua',
  'server/functions.lua',
  'modules/inventory/server.lua',
  'modules/inventory/devices.lua',
  'server/sound.lua',
  'server/gif.lua',
  'server/browser.lua',
  'server/battery.lua',
  'server/apps/events.lua',
  'server/apps/fetch.lua',
  'server/apps/camera.lua',
  'server/apps/framez.lua',
  'server/apps/message.lua',
  'server/apps/bills.lua',
  'modules/jobby/server.lua',
  'server/apps/music.lua',
  'server/apps/jobby.lua',
  'server/apps/sparkd.lua',
  'server/apps/chirp.lua',
  'server/apps/shade.lua',
  'modules/housing/server.lua',
  'server/apps/billingTaxes.lua',
  'server/apps/mail.lua',
  'server/apps/services.lua',
  'server/apps/notes.lua',
  'server/apps/voicememo.lua',
  'server/apps/phone.lua',
  'server/apps/photos.lua',
  'server/apps/valet.lua',
  'server/apps/cards.lua',
  'server/apps/huddle.lua',
  'server/apps/news.lua',
  'modules/voice/server.lua',
  'modules/exports/server.lua',
}

files {
  'config/AppStore.json',
  'config/DefaultPhoneData.json',
  'locales/*.json',
  'web/build/index.html',
  'web/build/**/*',
}

dependencies {
  'ox_lib',
  'oxmysql',
}

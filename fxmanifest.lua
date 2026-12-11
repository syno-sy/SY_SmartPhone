fx_version "cerulean"
games {
  "gta5",
  "rdr3"
}

description "React + Mantine Boilerplate"
author "SYNO"
version '1.0.0'

lua54 'yes'

ui_page 'web/build/index.html'

shared_scripts {
  '@ox_lib/init.lua', "shared/**/*"
}

client_scripts {
  'client/functions.lua',
  'client/sound.lua',
  'client/battery.lua',
  'client/client.lua',
  'client/init.lua',
  'client/signal.lua',
  'client/gameTime.lua',
  'client/widgets.lua',
  'client/animation.lua',
  'client/ui/ui.lua',
  'client/apps/camera.lua',
  'client/apps/message.lua',
  'client/apps/phone.lua',
  'client/apps/photos.lua',
  'client/apps/valet.lua',
}

server_scripts {
  '@oxmysql/lib/MySQL.lua',
  'modules/Frameworks/esx/server.lua',
  'modules/Frameworks/qbcore/server.lua',
  'modules/Frameworks/qbox/server.lua',
  'server/config.lua',
  'server/functions.lua',
  'server/sound.lua',
  'server/gif.lua',
  'server/battery.lua',
  'server/apps/camera.lua',
  'server/apps/message.lua',
  'server/apps/notes.lua',
  'server/apps/phone.lua',
  'server/apps/photos.lua',
  'server/apps/valet.lua',
}

files {
  'locales/*.json',
  'web/build/index.html',
  'web/build/**/*',
}

dependencies {
  'ox_lib',
  'oxmysql',
}

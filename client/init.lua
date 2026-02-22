local NotificationTitle = "SY_SmartPhone"

if Locale and type(Locale.Load) == 'function' then
    Locale.Load()
end

if not GetResourceState('ox_lib'):find('start') then
    print('ox_lib should be started before this resource')
    print(lib.context)
    if not lib or not cache then return end
end

-- Load locale
RegisterNUICallback('loadLocale', function(_, cb)
    local locale = Config.language or 'en'
    local JSON = LoadResourceFile(cache.resource, ('locales/%s.json'):format(locale))
    if not JSON then
        JSON = LoadResourceFile(cache.resource, 'locales/en.json')
        if lib and lib.notify then
            lib.notify({
                type = 'error',
                title = NotificationTitle,
                description = (Locale and type(Locale.t) == 'function') and
                    Locale.t('locale.notFound', { locale = locale }) or ("'" .. locale .. "' locale not found"),
                duration = 10000
            })
        end
    end
    if JSON then
        SendNUIMessage({
            action = 'setLocale',
            data = json.decode(JSON)
        })
    end
    cb(1)
end)

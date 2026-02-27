local ESX = exports['es_extended']:getSharedObject()

local DELIVERY_FEE = 120
local VAT          = 2
local TOTAL_COST   = DELIVERY_FEE + VAT  -- $122

RegisterNetEvent("valet:getVehicles")
AddEventHandler("valet:getVehicles", function()
    local src     = source
    local xPlayer = ESX.GetPlayerFromId(src)

    if not xPlayer then
        print("^1[Valet] ERROR: xPlayer is nil for source " .. src)
        return
    end

    local identifier = xPlayer.getIdentifier()
    print("^2[Valet] Getting vehicles for: " .. tostring(identifier))

    MySQL.query(
        'SELECT * FROM owned_vehicles WHERE owner = ?',
        { identifier },
        function(result)
            print("^2[Valet] DB result count: " .. tostring(result and #result or 0))

            if not result or #result == 0 then
                print("^1[Valet] No vehicles found for: " .. tostring(identifier))
                TriggerClientEvent('valet:showUI', src, {})
                return
            end

            local vehicles = {}
            for _, v in ipairs(result) do
                print("^2[Valet] Found vehicle: plate=" .. tostring(v.plate) .. " stored=" .. tostring(v.stored))

                local vehicleProps = json.decode(v.vehicle)

                if not vehicleProps then
                    print("^1[Valet] ERROR: Failed to decode vehicle JSON for plate: " .. tostring(v.plate))
                else
                    print("^2[Valet] Decoded model: " .. tostring(vehicleProps.model))
                end

                table.insert(vehicles, {
                    plate   = v.plate,
                    vehicle = vehicleProps,
                    stored  = v.stored
                })
            end

            print("^2[Valet] Sending " .. #vehicles .. " vehicles to client")
            TriggerClientEvent('valet:showUI', src, vehicles)
        end
    )
end)

RegisterNetEvent("valet:requestVehicle")
AddEventHandler("valet:requestVehicle", function(plate)
    local src     = source
    local xPlayer = ESX.GetPlayerFromId(src)

    if not xPlayer or not plate then return end

    local identifier = xPlayer.getIdentifier()

    MySQL.query(
        'SELECT * FROM owned_vehicles WHERE owner = ? AND plate = ? LIMIT 1',
        { identifier, plate },
        function(result)
            if not result or #result == 0 then
                TriggerClientEvent('valet:notify', src, '~r~Vehicle not found.')
                return
            end

            local v = result[1]

            if v.stored ~= 1 then
                TriggerClientEvent('valet:notify', src, '~r~That vehicle is not in the garage.')
                return
            end

            local vehicleProps = json.decode(v.vehicle)
            if not vehicleProps then
                TriggerClientEvent('valet:notify', src, '~r~Could not load vehicle data.')
                return
            end

            -- Check bank balance
            local bankBalance = xPlayer.getAccount('bank').money
            if bankBalance < TOTAL_COST then
                TriggerClientEvent('valet:notify', src, '~r~Insufficient funds. Need $' .. TOTAL_COST .. ' in bank.')
                return
            end

            -- Deduct from bank
            xPlayer.removeAccountMoney('bank', TOTAL_COST)

            -- Mark as outside
            MySQL.update(
                'UPDATE owned_vehicles SET stored = 0 WHERE owner = ? AND plate = ?',
                { identifier, plate }
            )

            -- Spawn on client
            TriggerClientEvent('valet:spawnVehicle', src, {
                plate = plate,
                props = vehicleProps
            })

            TriggerClientEvent('valet:notify', src, '~g~$' .. TOTAL_COST .. ' deducted from bank.')
        end
    )
end)
-- Garage integration, delivery and fees.

Config.Valet               = {

    -- Garage for Valet (modules/garage/server.lua): 'auto', 'jg-advancedgarages', 'cd_garage',
    -- 'qs-advancedgarages', 'okokGarage', 'op-garages', 'qb-garages', 'esx_garage', or 'default'
    -- for the framework's own vehicle table.
    GarageScript = "auto",

    RequestVehicle = true,

    -- A valet NPC drives the car to the player. Off: the car appears next to the player.
    ValetDrive = true,

    -- The server creates the car (and the valet). Off: the player's game does.
    ServerSideSpawn = true,

    DeliveryFee = 2500,

    -- Sending a car that is out back to the garage (0: free).
    ReturnFee = 1000,

    VAT = 0.02,
}

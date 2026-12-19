-- Sends in-game clock time to NUI when phone display might be visible.
-- os.time() is restricted on client; GetClockHours/GetClockMinutes work in-game.
---@async
CreateThread(function()
  while true do
    local hours = GetClockHours()
    local minutes = GetClockMinutes()
    local seconds = GetClockSeconds()
    local dayOfWeek = GetClockDayOfWeek()

    SendNUIMessage({
      action = 'gameTimeUpdate',
      data = {
        hours = type(hours) == 'number' and hours or 0,
        minutes = type(minutes) == 'number' and minutes or 0,
        seconds = type(seconds) == 'number' and seconds or 0,
        dayOfWeek = type(dayOfWeek) == 'number' and dayOfWeek or 0,
      },
    })

    Wait(1000)
  end
end)

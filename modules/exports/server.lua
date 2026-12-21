exports('GetPhoneNumberByIdentifier', Framework.GetPhoneByIdentifier)
exports('GetPhoneNumberBySource', SySmartPhone.GetPhoneBySource)
exports('GetSourceFromNumber', GetSourceByPhoneNumber)
exports('HasAirplaneMode', SySmartPhone.HasAirplaneMode)

---@param src integer
---@return table[]
exports('GetGallery', function(src)
    if type(src) ~= 'number' or not Framework.GetPlayerObject(src) then return {} end
    local gallery = SySmartPhone.GetMedia(src)
    for _, item in ipairs(gallery) do
        item.id = tonumber(item.id)
        item.url = item.src
        item.thumbnail = item.src
    end
    return gallery
end)

exports('GetPhoneItems',PhoneInventory.phones)
exports('SetPhoneMetadata',PhoneInventory.bind)
exports('GetInventoryItem',PhoneInventory.find)
exports('AddInventoryItem',PhoneInventory.add)
exports('RemoveInventoryItem',PhoneInventory.remove)
exports('CountPlayersByJob',Framework.CountJob)
exports('GetSourceByIdentifier',Framework.FindCharacter)
exports('GetOfflinePlayerByIdentifier',Framework.OfflineCharacter)

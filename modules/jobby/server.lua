--- Apply a change through the framework so its player cache and job events stay in sync.
---@param src integer
---@param job string
---@param grade number
---@param previous string
---@return boolean
function Framework.AssignJob(src, job, grade, previous)
    local player = Framework.GetPlayerObject(src)
    if not player then
        return false
    end
    local duty = player.PlayerData and player.PlayerData.job.onduty
    if Config.Framework == 'esx' then
        if job == previous then
            player.setJob(job, grade, player.getJob().onDuty)
        else
            player.setJob(job, grade)
        end
    elseif Config.Framework == 'qbox' then
        if job == 'unemployed' then
            exports.qbx_core:RemovePlayerFromJob(player.PlayerData.citizenid, previous)
        elseif job == previous then
            exports.qbx_core:AddPlayerToJob(player.PlayerData.citizenid, job, grade)
        else
            exports.qbx_core:SetJob(src, job, grade)
        end
    else
        if player.Functions.SetJob(job, grade) == false then
            return false
        end
    end
    if player.PlayerData and job == previous and duty ~= nil and duty ~= player.PlayerData.job.onduty then
        if Config.Framework == 'qbox' then
            exports.qbx_core:SetJobDuty(src, duty)
        else
            player.Functions.SetJobDuty(duty)
        end
    end
    local current = Framework.GetCharacter(src)
    return current ~= nil and current.job == job and current.grade == grade
end

--- Re-read the offline job and require an unchanged rank before updating.
---@param src integer
---@param boss SYCharacter
---@param member table
---@param job string
---@param grade integer
---@return boolean
function Framework.AssignOffline(src, boss, member, job, grade)
    local id = member.owner
    local row = Framework.OfflineCharacter(id)
    local current = Framework.GetCharacter(src)
    if
        not row
        or row.job ~= boss.job
        or row.grade ~= member.grade
        or not current
        or not current.boss
        or current.job ~= boss.job
        or current.grade ~= boss.grade
        or current.identifier ~= boss.identifier
        or Framework.FindCharacter(id)
    then
        return false
    end
    if Config.Framework == 'qbox' then
        if job == 'unemployed' then
            return exports.qbx_core:RemovePlayerFromJob(id, boss.job) == true
        end
        return exports.qbx_core:AddPlayerToJob(id, job, grade) == true
    end
    if Config.Framework == 'esx' then
        return MySQL.update.await(
            'UPDATE users SET job=?,job_grade=? WHERE identifier=? AND job=? AND job_grade=?',
            { job, grade, id, boss.job, row.grade }
        ) == 1
    end
    local def = Framework.GetJobs()[job]
    local rank = def and (def.grades[tostring(grade)] or def.grades[grade])
    if not rank then
        return false
    end
    local updated = {
        name = job,
        label = def.label,
        type = def.type or 'none',
        payment = rank.payment or 0,
        isboss = rank.isboss == true,
        onduty = false,
        grade = { level = grade, name = rank.name },
    }
    return MySQL.update.await(
        [[UPDATE players SET job=? WHERE citizenid=?
        AND JSON_UNQUOTE(JSON_EXTRACT(job,'$.name'))=? AND JSON_UNQUOTE(JSON_EXTRACT(job,'$.grade.level'))=?]],
        { json.encode(updated), id, boss.job, row.grade }
    ) == 1
end

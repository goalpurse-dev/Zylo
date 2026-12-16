-- Zyvo Studio Kit: THE CAMERA (a LocalScript in StarterPlayer.StarterPlayerScripts, only in this unsaved place).
-- In Play: hides every bit of Roblox UI, mutes all sound, shows a black lead-in, then films the shot list
-- (ReplicatedStorage.ZyvoShots) from the camera spots, in time with the server's clock, then ends on black.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local StarterGui = game:GetService("StarterGui")
local UserInputService = game:GetService("UserInputService")
local Lighting = game:GetService("Lighting")
local SoundService = game:GetService("SoundService")

local player = Players.LocalPlayer
local data = require(ReplicatedStorage:WaitForChild("ZyvoShots"))
local story = workspace:WaitForChild("ZyvoStory")
local spots = story:WaitForChild("Spots")
local shots = data.shots
local TAIL = 1.5
local LEAD = data.leadIn or 3
-- roll = 90: the camera is rolled so a tall 9:16 picture fills a wide viewport (Studio maximized, no phone
-- emulator); the recording is turned upright and cropped to 1080x1920 afterwards (scripts/make_vertical.sh)
local ROLL = data.roll or 0

-- 1. no Roblox UI in any frame
for _ = 1, 30 do
	if pcall(function() StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.All, false) end) then break end
	task.wait(0.1)
end
pcall(function() StarterGui:SetCore("ResetButtonCallback", false) end)
pcall(function() StarterGui:SetCore("TopbarEnabled", false) end)
pcall(function() game:GetService("GuiService").TouchControlsEnabled = false end) -- no thumbstick / jump button
UserInputService.MouseIconEnabled = false
UserInputService.ModalEnabled = true -- older Studio: this also hides the touch controls
task.spawn(function()
	pcall(function()
		local pm = player:WaitForChild("PlayerScripts"):WaitForChild("PlayerModule", 10)
		if pm then require(pm):GetControls():Disable() end
	end)
	local tg = player:WaitForChild("PlayerGui"):WaitForChild("TouchGui", 10)
	if tg then tg.Enabled = false end
end)

-- 2. silence (the footage has no audio; sound is added later)
local function mute(d)
	if d:IsA("Sound") then d.Volume = 0 end
end
for _, root in ipairs({ workspace, SoundService, player }) do
	for _, d in ipairs(root:GetDescendants()) do pcall(mute, d) end
	root.DescendantAdded:Connect(function(d) pcall(mute, d) end)
end
task.spawn(function()
	local ps = player:WaitForChild("PlayerScripts")
	local s = ps:WaitForChild("RbxCharacterSounds", 5)
	if s then s:Destroy() end
end)

-- 3. the black card (lead-in and tail)
local gui = Instance.new("ScreenGui")
gui.Name = "ZyvoBlack"
gui.IgnoreGuiInset = true
gui.DisplayOrder = 1000
gui.ResetOnSpawn = false
local black = Instance.new("Frame")
black.Size = UDim2.fromScale(1, 1)
black.BackgroundColor3 = Color3.new(0, 0, 0)
black.BorderSizePixel = 0
black.Parent = gui
-- the sync marker: half a second of magenta, 1.0 s before the story starts (late enough that the start time has
-- reached the client), so the crop script finds the viewport and the voice's second 0 in the screen recording
local marker = Instance.new("Frame")
marker.Size = UDim2.fromScale(1, 1)
marker.BackgroundColor3 = Color3.fromRGB(255, 0, 255)
marker.BorderSizePixel = 0
marker.Visible = false
marker.ZIndex = 2
marker.Parent = gui
gui.Parent = player:WaitForChild("PlayerGui")

-- 3b. UPRIGHT FLOATING TEXT. A BillboardGui is drawn flat on the screen, and the screen is rolled 90 degrees (ROLL):
--     make_vertical turns the recording 90 degrees counterclockwise, so a label drawn normally ends up lying on its
--     side in the final video. So here, in Play only, every BillboardGui in the story is turned 90 degrees clockwise
--     with its width and height swapped: upright in the final video, the same size as in Edit (the contact sheet's
--     stills, taken in Edit without the roll, show it as it will look). SurfaceGuis (sign text on a part) turn with the
--     world and need nothing. ZyvoNoTurn = true on a billboard leaves it alone.
local function sizeOf(u) return (u.Scale ~= 0) and u.Scale or u.Offset end
local function turnBillboard(g)
	if ROLL == 0 or not g:IsA("BillboardGui") or g:GetAttribute("ZyvoTurned") or g:GetAttribute("ZyvoNoTurn") then return end
	g:SetAttribute("ZyvoTurned", true)
	local s = g.Size
	local w, h = sizeOf(s.X), sizeOf(s.Y)
	if w <= 0 or h <= 0 then return end
	g.Size = UDim2.new(s.Y.Scale, s.Y.Offset, s.X.Scale, s.X.Offset)
	-- the old content in a holder the old shape, turned about the centre: it fills the swapped box exactly
	local holder = Instance.new("Frame")
	holder.Name = "ZyvoUpright"
	holder.BackgroundTransparency = 1
	holder.BorderSizePixel = 0
	holder.AnchorPoint = Vector2.new(0.5, 0.5)
	holder.Position = UDim2.fromScale(0.5, 0.5)
	holder.Size = UDim2.fromScale(w / h, h / w)
	holder.Rotation = ROLL
	for _, c in ipairs(g:GetChildren()) do c.Parent = holder end
	holder.Parent = g
end
for _, d in ipairs(story:GetDescendants()) do pcall(turnBillboard, d) end
story.DescendantAdded:Connect(function(d) pcall(turnBillboard, d) end)

-- 4. the camera maths
local cam = workspace.CurrentCamera
local focus = Lighting:FindFirstChild("ZyvoFocus")
local ShotCamera = require(ReplicatedStorage:WaitForChild("ZyvoShotCamera"))
local function fovFor(fovV) -- the story's vertical fov -> the viewport's FieldOfView (with the roll)
	if ROLL == 0 then return fovV end
	local vs = cam.ViewportSize
	local r = vs.X / math.max(1, vs.Y)
	local t = math.tan(math.rad(fovV / 2))
	local tvp = (r >= 16 / 9) and (t * 9 / 16) or (t * vs.Y / vs.X) -- the 9:16 frame = the centered 16:9 box, on its side
	return math.deg(2 * math.atan(tvp))
end
local warned = {}

-- 5. the timeline (the server sets workspace.ZyvoStart = when the voice's second 0 is)
while workspace:GetAttribute("ZyvoStart") == nil do task.wait() end
local start = workspace:GetAttribute("ZyvoStart")
local last = shots[#shots]
local endT = last and last.t1 or 0
local i = 1
RunService:BindToRenderStep("ZyvoCamera", Enum.RenderPriority.Camera.Value + 1, function()
	cam.CameraType = Enum.CameraType.Scriptable
	local t = workspace:GetServerTimeNow() - start
	if t < 0 or t >= endT then
		black.BackgroundTransparency = 0
		marker.Visible = t >= -1.0 and t < -0.5 -- the voice's second 0 = the marker's first frame + 1.0 s
		if t >= endT + TAIL then RunService:UnbindFromRenderStep("ZyvoCamera") end
		return
	end
	while shots[i + 1] and t >= shots[i].t1 do i += 1 end
	local s = shots[i]
	local a = (t - s.t0) / math.max(0.05, s.t1 - s.t0)
	local pos, target, fov = ShotCamera.view(spots, s, a, focus)
	if pos then
		black.BackgroundTransparency = 1
		marker.Visible = false
		cam.CFrame, cam.FieldOfView = CFrame.lookAt(pos, target) * CFrame.Angles(0, 0, math.rad(ROLL)), fovFor(fov)
	else
		if not warned[s.id] then
			warned[s.id] = true
			warn("ZyvoCamera: shot " .. tostring(s.id) .. " has no spot " .. tostring(s.spot))
		end
		black.BackgroundTransparency = 0
	end
end)

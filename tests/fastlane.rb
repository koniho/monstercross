# Run the real lane blocks against local stand-ins. No signing, network or store account.
require "tmpdir"

module UI
  def self.user_error!(message)
    raise ArgumentError, message
  end
end

def platform(name)
  @platform = name
  yield
end

def desc(*) end

def lane(name, &block)
  @lanes[[@platform, name]] = block
end

def bundle
  @bundle_built = true
end

def upload_to_play_store(**params)
  raise "Upload requested before signing" unless @bundle_built
  @bundle_built = false
  params
end

def google_play_track_version_codes(**params)
  params
end

def sh(command, *args, log: true)
  if @apple_commands
    @apple_commands << [command, *args]
    return @archive_id if args[1] == "ApplicationProperties.CFBundleIdentifier"
    return @internal_only if args[1] == "testFlightInternalTestingOnly"
    return ""
  end
  raise "Unexpected signing check" if log || args.last != @bundle_path
  case File.basename(command)
  when "jarsigner" then @verification
  when "keytool" then @certificate
  else raise "Unexpected command #{command}"
  end
end

def rejects(expected)
  yield
  raise "Expected rejection for #{expected}"
rescue ArgumentError => error
  raise unless error.message.include?(expected)
end

@lanes = {}
load File.expand_path("../fastlane/Fastfile", __dir__)
test_upload = @lanes.fetch([:android, :testing])
verify = @lanes.fetch([:android, :verify_access])
# Ignore other apps' settings, even on a developer machine with live credentials.
ENV.delete_if { |key, _| key.start_with?("MCX_", "SUPPLY_") }
rejects("MCX_PLAY_KEY_FILE") { test_upload.call({}) }
rejects("MCX_UPLOAD_STORE_FILE") { @lanes.fetch([:android, :bundle]).call }
[:ios, :mac].each { |target| rejects("MCX_ASC_KEY_FILE") { @lanes.fetch([target, :beta]).call } }
rejects("MCX_ASC_KEY_FILE") { @lanes.fetch([:ios, :testers]).call({}) }
Dir.mktmpdir do |dir|
  @bundle_path = File.join(dir, "example.aab")
  rejects("bundle missing") { verify_play_signature(@bundle_path) }
  File.write(@bundle_path, "stand-in")
  @verification = "jar is unsigned."
  rejects("signature missing") { verify_play_signature(@bundle_path) }
  @verification = "jar verified.\nThis jar contains unsigned entries."
  rejects("signature missing") { verify_play_signature(@bundle_path) }
  @verification = "jar verified."
  @certificate = "  SHA256: 00:01:02"
  rejects("Wrong MonsterCross upload certificate") { verify_play_signature(@bundle_path) }
  @certificate = "  SHA256: #{PLAY_UPLOAD_SHA256.scan(/../).join(':')}\n"
  verify_play_signature(@bundle_path)

  path = File.join(dir, "test.json")
  ENV["MCX_ASC_KEY_FILE"] = path
  config = { key_id: "test-id", issuer_id: "test-issuer" }
  File.write(path, JSON.generate(config))
  rejects("exactly one") { apple_key_options }
  File.write(path, JSON.generate(config.merge(key: "test-value", key_file: "test.p8")))
  rejects("exactly one") { apple_key_options }
  File.write(path, JSON.generate(config.merge(key: "test-value")))
  raise unless apple_key_options == config.merge(key_content: "test-value", is_key_content_base64: false)
  File.write(path, JSON.generate(config.merge(key_file: "test.p8")))
  rejects("readable file") { apple_key_options }
  key = File.join(dir, "test.p8")
  File.write(key, "not a real key")
  raise unless apple_key_options == config.merge(key_filepath: key)
  File.symlink(File.expand_path(__FILE__), File.join(dir, "checkout.p8"))
  File.write(path, JSON.generate(config.merge(key_file: "checkout.p8")))
  rejects("outside the checkout") { apple_key_options }
  ENV.delete("MCX_ASC_KEY_FILE")

  ENV["MCX_PLAY_KEY_FILE"] = path
  File.write(path, "{}")
  rejects("credential format") { verify.call({}) }
  File.write(path, JSON.generate(type: "service_account", client_email: "mock@example.invalid", private_key: "mock"))
  raise unless verify.call({}) == { package_name: "com.koniho.monstercross", track: "alpha", json_key: path }
  { nil => "alpha", "closed" => "alpha", "internal" => "internal" }.each do |channel, track|
    params = test_upload.call(channel: channel)
    raise unless params[:package_name] == "com.koniho.monstercross" && params[:track] == track
    raise unless params[:release_status] == "draft" && !params[:track_promote_to]
    raise unless params[:skip_upload_images] && params[:skip_upload_screenshots] && params[:skip_upload_metadata]
    raise if params[:skip_upload_changelogs] || params[:skip_upload_aab]
    code = params[:version_name][/\((\d+)\)\z/, 1]
    raise unless params[:skip_upload_apk] && code && params[:aab].end_with?("/build/play/MonsterCross-#{code}.aab")
  end
  %w[production beta wear:production].each do |channel|
    rejects("Choose channel") { test_upload.call(channel: channel) }
  end
  %w[SUPPLY_TRACK_PROMOTE_TO SUPPLY_ROOT_URL SUPPLY_MAPPING SUPPLY_MAPPING_PATHS SUPPLY_JSON_KEY_DATA].each do |setting|
    ENV[setting] = "unrelated"
    rejects(setting) { test_upload.call({}) }
    ENV.delete(setting)
  end
  raise if @bundle_built
end

# Use distinct external groups and app-specific tester records, as in TestFlight.
module FakeTestFlight
  Group = Struct.new(:name, :id, :is_internal_group, :public_link_enabled)
  FROM = Group.new("koniho-ios-testers", "from", false, true)
  TO = Group.new("koniho-ios-testers", "to", false, false)
  Detail = Struct.new(:external_build_state, :auto_notify_enabled)
  Build = Struct.new(:version, :build_beta_detail)
  DETAIL = Detail.new("WAITING_FOR_BETA_REVIEW", true)
  App = Struct.new(:bundle_id, :get_beta_groups) do
    def self.find(bundle)
      group = { "com.dddumpling.game.ios" => FROM, "com.koniho.monstercross" => TO }.fetch(bundle)
      new(bundle, [Group.new(group.name, "internal", true, false), group])
    end
  end
  BetaTester = Struct.new(:email, :invite_type, :state) do
    def self.all(filter:)
      raise unless filter.keys == [:betaGroups]
      TESTERS.fetch(filter[:betaGroups]).dup
    end
  end
  TESTERS = {
    "from" => [
      BetaTester.new(nil, "PUBLIC_LINK", "INSTALLED"),
      BetaTester.new("first@example.invalid", "EMAIL", "INSTALLED"),
      BetaTester.new("SECOND@example.invalid", "EMAIL", "INVITED"),
      BetaTester.new("second@example.invalid", "EMAIL", "INVITED"),
      BetaTester.new("revoked@example.invalid", "EMAIL", "REVOKED")
    ],
    "to" => [
      BetaTester.new("first@example.invalid", "EMAIL", "INVITED"),
      BetaTester.new("unrelated@example.invalid", "EMAIL", "ACCEPTED")
    ]
  }

  def self.get_builds(filter:, includes:, sort:, limit:)
    raise unless filter[:betaGroups] == TO.id && filter["preReleaseVersion.platform"] == "IOS"
    raise unless filter[:expired] == "false" && filter[:processingState] == "VALID"
    raise unless filter[:buildAudienceType] == "APP_STORE_ELIGIBLE" && includes == "buildBetaDetail"
    raise unless limit == 1 && sort == "-uploadedDate"
    Struct.new(:to_models).new([Build.new("4", DETAIL)])
  end

  def self.post_beta_tester_assignment(beta_group_ids:, attributes:)
    raise unless beta_group_ids == ["to"] && attributes == { email: "second@example.invalid" }
    TESTERS["to"] << BetaTester.new(attributes[:email], "EMAIL", "NOT_INVITED")
  end
end

report = MonsterCrossTesters.run(FakeTestFlight)
raise unless report.values_at(:source_emails, :anonymous, :added, :missing) == [2, 1, 0, 1]
raise if report.to_s.include?("@")
FakeTestFlight::TO.public_link_enabled = true
rejects("private") { MonsterCrossTesters.run(FakeTestFlight, invite: true) }
FakeTestFlight::TO.public_link_enabled = false
FakeTestFlight::DETAIL.external_build_state = "NOT_APPLICABLE"
rejects("eligible") { MonsterCrossTesters.run(FakeTestFlight, invite: true) }
FakeTestFlight::DETAIL.external_build_state = "WAITING_FOR_BETA_REVIEW"
report = MonsterCrossTesters.run(FakeTestFlight, invite: true)
raise unless report.values_at(:added, :missing) == [1, 0]
raise unless MonsterCrossTesters.run(FakeTestFlight, invite: true)[:added].zero?
raise unless FakeTestFlight::TESTERS["to"].size == 3 && FakeTestFlight::TESTERS["from"].size == 5
puts "Verified read-only TestFlight counts, privacy checks, eligible builds and duplicate-free invitations."

# Exercise both internal lanes. No Xcode or Apple account is used here.
@apple_commands = []
[:ios, :mac].each do |target|
  internal = @lanes.fetch([target, :internal])
  ENV.delete("MCX_APPLE_TEAM_ID")
  rejects("MCX_APPLE_TEAM_ID") { internal.call }
  ENV["MCX_APPLE_TEAM_ID"] = "invalid"
  rejects("Invalid Apple team ID") { internal.call }
  ENV["MCX_APPLE_TEAM_ID"] = "A123456789"
  @archive_id = "example.unrelated"
  @internal_only = "true"
  rejects("Unexpected Apple bundle ID") { internal.call }
  @archive_id = "com.koniho.monstercross"
  @internal_only = "false"
  rejects("Missing internal TestFlight restriction") { internal.call }
  raise if @apple_commands.any? { |cmd| cmd.include?("-exportArchive") }

  @apple_commands.clear
  @internal_only = "true"
  internal.call
  raise unless @apple_commands.first == ["node", "../scripts/check-apple-icon.mjs"]
  raise unless @apple_commands[1] == ["npm", "run", "#{target}:sync"]
  archive, upload = @apple_commands.select { |cmd| cmd.first == "xcodebuild" }
  raise unless archive.include?("DEVELOPMENT_TEAM=A123456789") && archive.include?("CODE_SIGN_STYLE=Automatic")
  raise unless archive.include?(target == :mac ? "generic/platform=macOS" : "generic/platform=iOS")
  raise unless upload.include?("-exportArchive") && upload.include?("-allowProvisioningUpdates")
  raise unless upload[upload.index("-archivePath") + 1] == archive[archive.index("-archivePath") + 1]
  options = File.read(upload[upload.index("-exportOptionsPlist") + 1])
  raise unless options.match?(%r{<key>testFlightInternalTestingOnly</key>\s*<true/>})
  raise unless options.match?(%r{<key>destination</key>\s*<string>upload</string>})
  raise unless options.match?(%r{<key>method</key>\s*<string>app-store-connect</string>})
  @apple_commands.clear
end
puts "Verified Play testing drafts, signing checks and internal-only iOS and Mac TestFlight uploads offline."

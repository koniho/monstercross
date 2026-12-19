# TestFlight uses separate group and tester records for each app, even on
# the same team. Match by email in memory and report only aggregate counts.
module MonsterCrossTesters
  SOURCE = "com.dddumpling.game.ios"
  TARGET = "com.koniho.monstercross"
  GROUP = "koniho-ios-testers"
  REVIEW_STATES = %w[WAITING_FOR_BETA_REVIEW IN_BETA_REVIEW BETA_APPROVED READY_FOR_BETA_TESTING IN_BETA_TESTING].freeze

  module_function

  def external_group(api, bundle)
    app = api::App.find(bundle)
    raise ArgumentError, "Check app access for #{bundle}" unless app && app.bundle_id == bundle
    groups = app.get_beta_groups.select { |g| g.name == GROUP && g.is_internal_group == false }
    raise ArgumentError, "Expected one external #{GROUP} group for #{bundle}" unless groups.size == 1
    groups.first
  end

  def members(api, group)
    # Apple accepts one relationship filter. The group was scoped to its app above.
    api::BetaTester.all(filter: { betaGroups: group.id })
  end

  def emails(testers)
    testers.map { |t| t.email.to_s.strip.downcase }.reject(&:empty?).uniq
  end

  def run(api, invite: false)
    from = external_group(api, SOURCE)
    to = external_group(api, TARGET)
    raise ArgumentError, "MonsterCross group must be private" unless to.public_link_enabled == false
    source_testers = members(api, from)
    named = emails(source_testers.select { |t| t.invite_type == "EMAIL" && t.state != "REVOKED" })
    current = members(api, to)
    missing = named - emails(current)
    build = api.get_builds(
      filter: { betaGroups: to.id, "preReleaseVersion.platform" => "IOS",
                buildAudienceType: "APP_STORE_ELIGIBLE", processingState: "VALID", expired: "false" },
      includes: "buildBetaDetail", sort: "-uploadedDate", limit: 1
    ).to_models.first
    detail = build&.build_beta_detail
    added = 0
    if invite && !missing.empty?
      unless REVIEW_STATES.include?(detail&.external_build_state)
        raise ArgumentError, "Submit an eligible iOS build for beta review and attach it to #{GROUP} first"
      end
      missing.each do |email|
        # Cross-app tester ID assignments fail even when both apps share a team.
        api.post_beta_tester_assignment(beta_group_ids: [to.id], attributes: { email: email })
        added += 1
      end
      current = members(api, to)
      raise "Check TestFlight group membership" unless (named - emails(current)).empty?
    end
    {
      group: GROUP, build: build&.version, review: detail&.external_build_state,
      automatic_notifications: detail&.auto_notify_enabled, source_emails: named.size,
      anonymous: source_testers.count { |t| t.email.to_s.strip.empty? },
      added: added, missing: (named - emails(current)).size, states: current.group_by(&:state).transform_values(&:size)
    }
  end
end

# Creates one switchable rule per automatic message (all ON, i.e. exactly today's behaviour) plus the
# master-switch row, so Admin > Push Alerts is populated straight after migrating. Nothing is changed or removed.

from django.db import migrations


def seed(apps, schema_editor):
    from notifications.catalog import EVENTS
    Rule = apps.get_model('notifications', 'NotificationRule')
    Channels = apps.get_model('notifications', 'NotificationChannelSetting')
    Channels.objects.get_or_create(pk=1)
    for event in EVENTS:
        Rule.objects.get_or_create(
            key=event['key'],
            defaults={'audience': event['audience'], 'label': event['label'], 'description': event['description']},
        )


class Migration(migrations.Migration):

    dependencies = [
        ('notifications', '0002_notification_controls_and_custom_alerts'),
    ]

    operations = [
        migrations.RunPython(seed, migrations.RunPython.noop),
    ]
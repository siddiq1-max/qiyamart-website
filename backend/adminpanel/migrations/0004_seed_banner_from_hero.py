# Keeps today's storefront identical after the upgrade: the existing hero banner (title, subtitle,
# image from Store Settings) becomes the first editable Banner. Nothing is deleted or changed.

from django.db import migrations


def seed_banner(apps, schema_editor):
    StoreSetting = apps.get_model('adminpanel', 'StoreSetting')
    Banner = apps.get_model('adminpanel', 'Banner')
    if Banner.objects.exists():
        return
    setting = StoreSetting.objects.filter(pk=1).first()
    if setting is None:
        return
    image = (setting.hero_banner_image or '').strip()
    if not image.lower().startswith(('http://', 'https://')) or len(image) > 2000:
        image = ''   # only reuse a normal image link; anything else is left for the admin to re-add
    Banner.objects.create(
        badge_text='SPECIAL OFFER',
        title=setting.hero_banner_title or 'Superfast Grocery Delivery',
        subtitle=setting.hero_banner_subtitle or '',
        image=image or None,
        theme='emerald',
        link_type='NONE',
        is_active=True,
        display_order=0,
    )


class Migration(migrations.Migration):

    dependencies = [
        ('adminpanel', '0003_banner'),
    ]

    operations = [
        migrations.RunPython(seed_banner, migrations.RunPython.noop),
    ]
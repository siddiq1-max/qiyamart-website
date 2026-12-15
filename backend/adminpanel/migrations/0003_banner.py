import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('adminpanel', '0002_storesetting_hero_banner_image_and_more'),
        ('products', '0007_long_image_urls'),
    ]

    operations = [
        migrations.CreateModel(
            name='Banner',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('badge_text', models.CharField(blank=True, default='', max_length=60)),
                ('title', models.CharField(max_length=120)),
                ('subtitle', models.CharField(blank=True, default='', max_length=250)),
                ('image', models.ImageField(blank=True, max_length=2000, null=True, upload_to='banners/')),
                ('theme', models.CharField(choices=[('emerald', 'Green'), ('orange', 'Orange'), ('blue', 'Blue'), ('purple', 'Purple'), ('rose', 'Rose'), ('dark', 'Dark')], default='emerald', max_length=20)),
                ('button_text', models.CharField(blank=True, default='', max_length=40)),
                ('link_type', models.CharField(choices=[('NONE', 'No button'), ('CATEGORY', 'Category / subcategory'), ('PRODUCT', 'Product'), ('PAGE', 'App page'), ('URL', 'Web address')], default='NONE', max_length=10)),
                ('link_value', models.CharField(blank=True, default='', max_length=500)),
                ('is_active', models.BooleanField(default=True)),
                ('display_order', models.PositiveIntegerField(db_index=True, default=0)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('category', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='banners', to='products.category')),
                ('product', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='banners', to='products.product')),
            ],
            options={
                'ordering': ['display_order', 'id'],
            },
        ),
    ]
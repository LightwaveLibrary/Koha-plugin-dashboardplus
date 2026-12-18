package Koha::Plugin::Com::LightwaveLibrary::DashboardPlus;

# DashboardPlus: adds a live statistics dashboard to the bottom of the
# Koha staff interface main page. It does not read or change News items.

use Modern::Perl;

use base qw(Koha::Plugins::Base);

use C4::Context;
use JSON qw( decode_json );

use Koha::Plugin::Com::LightwaveLibrary::DashboardPlus::I18N;

our $VERSION         = '0.1.0';
our $MINIMUM_VERSION = '24.05.00.000';

our $metadata = {
    name            => 'DashboardPlus',
    author          => 'Lightwave Library',
    date_authored   => '2026-12-18',
    date_updated    => '2026-12-18',
    minimum_version => $MINIMUM_VERSION,
    maximum_version => undef,
    version         => $VERSION,
    description     => 'Adds a live statistics dashboard to the bottom of the staff interface main page.',
};

my %DEFAULTS = (
    enabled         => 1,
    title           => '',    # empty: the translated "Daily Statistics"
    refresh_seconds => 60,
);

sub new {
    my ( $class, $args ) = @_;
    $args->{metadata} = $metadata;
    $args->{metadata}->{class} = $class;
    return $class->SUPER::new($args);
}

sub install {
    my ($self) = @_;
    $self->store_data( {%DEFAULTS} );
    return 1;
}

sub upgrade {
    my ($self) = @_;
    for my $key ( keys %DEFAULTS ) {
        $self->store_data( { $key => $DEFAULTS{$key} } )
            unless defined $self->retrieve_data($key);
    }
    $self->store_data( { last_upgraded => $VERSION } );
    return 1;
}

sub uninstall { return 1 }

sub setting {
    my ( $self, $key ) = @_;
    my $value = $self->retrieve_data($key);
    return defined $value ? $value : $DEFAULTS{$key};
}

sub configure {
    my ( $self, $args ) = @_;
    my $cgi = $self->{cgi};

    if ( ( $cgi->param('op') // '' ) eq 'cud-save' ) {
        my $refresh = $cgi->param('refresh_seconds') // '';
        $refresh = $DEFAULTS{refresh_seconds} unless $refresh =~ /^\d+$/;
        $refresh = 15 if $refresh < 15;

        $self->store_data(
            {
                enabled         => $cgi->param('enabled') ? 1 : 0,
                title           => scalar( $cgi->param('title') ) // $DEFAULTS{title},
                refresh_seconds => $refresh,
            }
        );
        $self->go_home();
        return;
    }

    my $template = $self->get_template( { file => 'configure.tt' } );
    $template->param(
        ( map { $_ => $self->setting($_) } keys %DEFAULTS ),
        T => Koha::Plugin::Com::LightwaveLibrary::DashboardPlus::I18N->new( _staff_language($cgi) ),
    );
    $self->output_html( $template->output() );
}

# The staff member's Koha language, e.g. "es-ES".
sub _staff_language {
    my ($cgi) = @_;
    my $lang = eval { require C4::Languages; C4::Languages::getlanguage($cgi) };
    return $lang || 'en';
}

# Staff interface JavaScript. Koha calls this on every staff page; the script
# itself does nothing unless it is running on the main page.
my %ASSET;

sub _asset {
    my ( $self, $file ) = @_;
    return $ASSET{$file} //= $self->mbf_read($file);
}

sub intranet_js {
    my ($self) = @_;
    return q{} unless $self->setting('enabled');

    my $setup = JSON->new->canonical->encode(
        {
            title           => $self->setting('title'),
            refresh_seconds => 0 + $self->setting('refresh_seconds'),
            api             => '/api/v1/contrib/' . $self->api_namespace,
            i18n            => _catalogues(),
        }
    );
    my $js = $self->_asset('js/dashboard.js');

    # Keep a "</script>" inside the text from ending the tag early.
    s{</}{<\\/}g for $setup;
    s{</script}{<\\/script}gi for $js;
    return qq{<script>\nwindow.DashboardPlusSetup = $setup;\n$js\n</script>};
}

# Every shipped language, each already filled in with English where it has gaps. The script
# picks one from the page's <html lang>, which Koha sets to the staff member's language.
my $CATALOGUES;

sub _catalogues {
    return $CATALOGUES //= {
        map { $_->{code} => Koha::Plugin::Com::LightwaveLibrary::DashboardPlus::I18N->new( $_->{code} )->table }
            @{ Koha::Plugin::Com::LightwaveLibrary::DashboardPlus::I18N::languages() }
    };
}

sub api_namespace { return 'dashboardplus' }

sub api_routes {
    my ($self) = @_;
    return decode_json( $self->mbf_read('openapi.json') );
}

1;
